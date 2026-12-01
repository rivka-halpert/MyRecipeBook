import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";
import { decodeHtml, isBlockedAddress, safeFetch, validateExternalUrl } from "./safe-fetch";

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.5.4",
    "192.168.0.100",
    "169.254.169.254", // cloud metadata
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::",
    "fe80::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:192.168.1.1",
    "not-an-ip",
  ])("blocks %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(["8.8.8.8", "151.101.1.69", "2606:4700::6810:84e5", "::ffff:8.8.8.8"])("allows public %s", (ip) =>
    expect(isBlockedAddress(ip)).toBe(false),
  );
});

describe("validateExternalUrl", () => {
  it("accepts normal recipe links", () => {
    expect(validateExternalUrl(" https://www.example.co.il/recipe/1 ").hostname).toBe("www.example.co.il");
  });
  it.each([
    "ftp://example.com/a",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "http://localhost:3000/api/export",
    "http://127.0.0.1/",
    "http://[::1]/",
    "http://192.168.0.1/admin",
    "http://169.254.169.254/latest/meta-data",
    "http://user:pass@example.com/",
    "https://example.com:8443/",
    "http://router.local/",
    "not a url",
  ])("rejects %s", (url) => expect(() => validateExternalUrl(url)).toThrow());
});

describe("safeFetch", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/redirect") return res.writeHead(302, { Location: "/page" }).end();
      if (req.url === "/page") return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end("<h1>שלום</h1>");
      if (req.url === "/gzip") {
        res.writeHead(200, { "Content-Type": "text/html", "Content-Encoding": "gzip" });
        return res.end(zlib.gzipSync("<p>מכווץ</p>"));
      }
      if (req.url === "/big") return res.writeHead(200).end("x".repeat(5000));
      if (req.url === "/private-redirect") return res.writeHead(302, { Location: "http://10.0.0.1/" }).end();
      res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const opts = { maxBytes: 1000, accept: "text/html", allowPrivate: true };

  it("refuses to reach a local server (SSRF protection)", async () => {
    await expect(safeFetch(`${base}/page`, { maxBytes: 1000, accept: "text/html" })).rejects.toThrow(/פנימית|נתמך/);
  });

  it("follows redirects and returns the final URL", async () => {
    const res = await safeFetch(`${base}/redirect`, opts);
    expect(res.finalUrl).toBe(`${base}/page`);
    expect(decodeHtml(res.body, res.contentType)).toBe("<h1>שלום</h1>");
  });

  it("decompresses gzip", async () => {
    const res = await safeFetch(`${base}/gzip`, opts);
    expect(decodeHtml(res.body, res.contentType)).toBe("<p>מכווץ</p>");
  });

  it("enforces the size limit", async () => {
    await expect(safeFetch(`${base}/big`, opts)).rejects.toThrow(/גדול/);
  });

  it("reports 404 in Hebrew", async () => {
    await expect(safeFetch(`${base}/missing`, opts)).rejects.toThrow(/לא נמצא/);
  });

  it("re-validates redirect targets", async () => {
    // With protection on, the first hop is already refused; this checks the redirect validator directly.
    expect(() => validateExternalUrl(new URL("http://10.0.0.1/", base).toString())).toThrow();
  });
});

describe("decodeHtml", () => {
  it("honors windows-1255 (old Hebrew sites)", () => {
    const body = Buffer.from([0xf9, 0xec, 0xe5, 0xed]); // "שלום" in windows-1255
    expect(decodeHtml(body, "text/html; charset=windows-1255")).toBe("שלום");
  });
  it("reads the charset from a meta tag", () => {
    const body = Buffer.concat([Buffer.from('<meta charset="windows-1255">'), Buffer.from([0xf9, 0xec, 0xe5, 0xed])]);
    expect(decodeHtml(body, "text/html")).toContain("שלום");
  });
});
