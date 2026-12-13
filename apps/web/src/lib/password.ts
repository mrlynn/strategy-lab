import "server-only";
import { createHash, scrypt, timingSafeEqual } from "node:crypto";

// Checking the "user name and password" sign-in. The hash is made by
// `npm run password` (scripts/setup/password.mjs); keep the format in step:
// scrypt:<N>:<r>:<p>:<salt>:<hash>, salt and hash in base64url.

const MAX_MEM = 256 * 1024 * 1024;

interface ParsedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

export function parsePasswordHash(stored: string | undefined): ParsedHash | null {
  const parts = String(stored ?? "")
    .trim()
    .split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [, n = "", r = "", p = "", salt = "", hash = ""] = parts;
  const N = Number(n);
  const R = Number(r);
  const P = Number(p);
  if (![N, R, P].every((x) => Number.isInteger(x) && x > 0)) return null;
  if (N < 1024 || N > 1 << 20 || (N & (N - 1)) !== 0) return null;
  if (R > 32 || P > 16) return null;
  const saltBuf = Buffer.from(salt, "base64url");
  const hashBuf = Buffer.from(hash, "base64url");
  if (saltBuf.length < 8 || hashBuf.length < 16) return null;
  return { N, r: R, p: P, salt: saltBuf, hash: hashBuf };
}

function scryptAsync(password: string, h: ParsedHash): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(
      password.normalize("NFKC"),
      h.salt,
      h.hash.length,
      { N: h.N, r: h.r, p: h.p, maxmem: MAX_MEM },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}

/** Compare two strings in constant time (by hashing both to the same length first). */
function sameText(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Check a user name and password against the saved ones. The password is
 * always hashed, even when the user name is wrong, so a wrong name takes as
 * long to refuse as a wrong password.
 */
export async function checkCredentials(
  username: string,
  password: string,
  expected: { username: string; passwordHash: string },
): Promise<boolean> {
  const parsed = parsePasswordHash(expected.passwordHash);
  if (!parsed || !password) return false;
  const got = await scryptAsync(password, parsed);
  const passwordOk = timingSafeEqual(got, parsed.hash);
  const nameOk = sameText(username.trim().toLowerCase(), expected.username.trim().toLowerCase());
  return passwordOk && nameOk;
}

// ── too many tries ────────────────────────────────────────────────────────────

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const failures = new Map<string, number[]>();

/** True when this address has had too many wrong passwords in the last 15 minutes. */
export function tooManyTries(key: string, now = Date.now()): boolean {
  const recent = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length) failures.set(key, recent);
  else failures.delete(key);
  return recent.length >= MAX_FAILURES;
}

export function recordFailure(key: string, now = Date.now()): void {
  const list = failures.get(key) ?? [];
  list.push(now);
  failures.set(key, list);
  // Don't let a flood of addresses grow the map without end.
  if (failures.size > 1000) failures.delete(failures.keys().next().value!);
}

export function clearFailures(key: string): void {
  failures.delete(key);
}
