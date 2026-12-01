import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/** Password hashing with scrypt (memory-hard, built into Node). Format: scrypt$N$r$p$salt$hash */

const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

function scrypt(password: string, salt: Buffer, keyLen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, keyLen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, KEY_LEN, { N, r: R, p: P });
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, saltB64, keyB64] = stored.split("$");
  if (alg !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scrypt(password.normalize("NFKC"), Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** A random session token (sent to the browser) – only its SHA-256 is stored. */
export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Constant-time comparison of two strings (via their hashes, so length differences don't leak). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(a), "hex"), Buffer.from(sha256(b), "hex"));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// ---------- admin code ----------

/** The admin code comes only from the server's environment; it is never sent to the browser. */
export function adminCodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_CODE);
}

/** A user is admin while the hash they unlocked with matches the current ADMIN_CODE (changing it revokes all). */
export function currentAdminHash(): string | null {
  const code = process.env.ADMIN_CODE;
  return code ? sha256(`admin:${code}`) : null;
}

export function checkAdminCode(candidate: string): boolean {
  const code = process.env.ADMIN_CODE;
  return Boolean(code) && safeEqual(candidate.trim(), code!);
}

// ---------- brute-force protection ----------

const attempts = new Map<string, { count: number; until: number }>();

/** Allows `max` failures per key within the lockout window; returns false while locked out. */
export function allowAttempt(key: string, max = 8): boolean {
  const a = attempts.get(key);
  if (!a || a.until < Date.now()) return true;
  return a.count < max;
}

export function recordFailure(key: string, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.until < now) attempts.set(key, { count: 1, until: now + windowMs });
  else a.count++;
}

export function clearFailures(key: string) {
  attempts.delete(key);
}
