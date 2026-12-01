import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";
import { UserFacingError } from "./repository";

/**
 * Server-side fetch for user-supplied URLs (recipe import) with SSRF protection:
 * - http/https only, default ports only, no credentials in the URL;
 * - every resolved IP is checked at connect time (no DNS-rebinding gap), private/loopback/link-local blocked;
 * - redirects are followed manually and each hop is re-validated;
 * - hard limits on time and (decompressed) size.
 */

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

export function isBlockedAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return blocked.check(ip, "ipv4");
  if (family === 6) {
    const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blocked.check(mapped[1], "ipv4");
    return blocked.check(ip, "ipv6");
  }
  return true; // not an IP at all
}

export class SafeFetchError extends UserFacingError {}

export function validateExternalUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new SafeFetchError("הקישור אינו תקין");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SafeFetchError("אפשר לייבא רק מקישורי http או https");
  if (url.username || url.password) throw new SafeFetchError("הקישור אינו תקין");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal"))
    throw new SafeFetchError("אי אפשר לייבא מכתובת פנימית");
  if (isIP(host) && isBlockedAddress(host)) throw new SafeFetchError("אי אפשר לייבא מכתובת פנימית");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SafeFetchError("הקישור אינו נתמך");
  return url;
}

/** DNS lookup that refuses private addresses. Runs at connect time, so the checked IP is the one used. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isBlockedAddress(a.address))) {
      return callback(new SafeFetchError("אי אפשר לייבא מכתובת פנימית"), "", 4);
    }
    if ((options as dns.LookupOptions).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export interface SafeFetchOptions {
  maxBytes: number;
  accept: string;
  timeoutMs?: number;
  maxRedirects?: number;
  /** Tests only: allow loopback/private targets. */
  allowPrivate?: boolean;
}

export interface SafeFetchResult {
  body: Buffer;
  contentType: string;
  finalUrl: string;
}

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function requestOnce(url: URL, opts: SafeFetchOptions, signal: AbortSignal) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; stream: Readable }>((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: opts.accept,
          "Accept-Language": "he,en;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
        },
        lookup: opts.allowPrivate ? undefined : safeLookup,
        signal,
      },
      (res) => resolve({ status: res.statusCode ?? 0, headers: res.headers, stream: res }),
    );
    req.on("error", reject);
    req.end();
  });
}

function decode(stream: Readable, encoding: string | undefined): Readable {
  switch ((encoding ?? "").toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return stream.pipe(zlib.createGunzip());
    case "deflate":
      return stream.pipe(zlib.createInflate());
    case "br":
      return stream.pipe(zlib.createBrotliDecompress());
    default:
      return stream;
  }
}

async function readLimited(stream: Readable, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) {
      stream.destroy();
      throw new SafeFetchError("הדף גדול מדי לייבוא");
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export async function safeFetch(rawUrl: string, opts: SafeFetchOptions): Promise<SafeFetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 12000);
  try {
    let url = opts.allowPrivate ? new URL(rawUrl) : validateExternalUrl(rawUrl);
    for (let hop = 0; hop <= (opts.maxRedirects ?? 5); hop++) {
      const res = await requestOnce(url, opts, controller.signal);
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        res.stream.resume();
        const next = new URL(res.headers.location, url).toString();
        url = opts.allowPrivate ? new URL(next) : validateExternalUrl(next);
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        res.stream.resume();
        throw new SafeFetchError(
          [401, 402, 403, 406, 429, 451].includes(res.status)
            ? "האתר חוסם ייבוא אוטומטי. אפשר להעתיק את המתכון ידנית"
            : res.status === 404
              ? "הדף לא נמצא – כדאי לבדוק את הקישור"
              : "האתר לא החזיר את הדף. נסו שוב מאוחר יותר",
        );
      }
      const declared = Number(res.headers["content-length"] ?? 0);
      if (declared > opts.maxBytes) {
        res.stream.destroy();
        throw new SafeFetchError("הדף גדול מדי לייבוא");
      }
      const body = await readLimited(decode(res.stream, res.headers["content-encoding"]), opts.maxBytes);
      return { body, contentType: String(res.headers["content-type"] ?? ""), finalUrl: url.toString() };
    }
    throw new SafeFetchError("יותר מדי הפניות בקישור");
  } catch (e) {
    if (e instanceof SafeFetchError) throw e;
    if (controller.signal.aborted) throw new SafeFetchError("האתר לא הגיב בזמן. נסו שוב");
    const code = (e as NodeJS.ErrnoException)?.code;
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") throw new SafeFetchError("לא מצאנו את האתר – כדאי לבדוק את הקישור");
    throw new SafeFetchError("לא הצלחנו להתחבר לאתר");
  } finally {
    clearTimeout(timer);
  }
}

/** Decodes HTML honoring the declared charset (old Hebrew sites still use windows-1255). */
export function decodeHtml(body: Buffer, contentType: string): string {
  const fromHeader = contentType.match(/charset=["']?([\w-]+)/i)?.[1];
  const head = body.subarray(0, 4096).toString("latin1");
  const fromMeta = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  const charset = (fromHeader ?? fromMeta ?? "utf-8").toLowerCase();
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}
