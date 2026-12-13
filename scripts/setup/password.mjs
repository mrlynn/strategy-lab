// Password hashing for the "user name and password" sign-in. Plain Node with
// no dependencies, so the setup wizard can use it before `npm install`.
//
// The web app has its own copy in apps/web/src/lib/password.ts; a test checks
// that each can read the other's hashes. Keep the two in step.
//
// Format: scrypt:<N>:<r>:<p>:<salt>:<hash>, salt and hash in base64url. Only
// letters, digits, "-", "_" and ":", so it sits in .env.local without quotes
// and nothing tries to expand it.

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const N = 65536;
const R = 8;
const P = 1;
const KEY_LEN = 32;
const MAX_MEM = 256 * 1024 * 1024;

/** Turn a password into a hash that's safe to keep in .env.local. */
export function hashPassword(password) {
  if (typeof password !== "string" || password.length === 0)
    throw new Error("The password can't be empty");
  const salt = randomBytes(16);
  const hash = scryptSync(password.normalize("NFKC"), salt, KEY_LEN, {
    N,
    r: R,
    p: P,
    maxmem: MAX_MEM,
  });
  return ["scrypt", N, R, P, salt.toString("base64url"), hash.toString("base64url")].join(":");
}

/** Pull a stored hash apart, or null if it isn't one this code made. */
export function parsePasswordHash(stored) {
  const parts = String(stored ?? "")
    .trim()
    .split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [, n, r, p, salt, hash] = parts;
  const nums = [n, r, p].map(Number);
  if (!nums.every((x) => Number.isInteger(x) && x > 0)) return null;
  // N must be a power of two; keep the cost within what we'd ever write.
  if (nums[0] < 1024 || nums[0] > 1 << 20 || (nums[0] & (nums[0] - 1)) !== 0) return null;
  if (nums[1] > 32 || nums[2] > 16) return null;
  const saltBuf = Buffer.from(salt, "base64url");
  const hashBuf = Buffer.from(hash, "base64url");
  if (saltBuf.length < 8 || hashBuf.length < 16) return null;
  return { N: nums[0], r: nums[1], p: nums[2], salt: saltBuf, hash: hashBuf };
}

/** Does this password match the stored hash? False for a malformed hash. */
export function verifyPassword(password, stored) {
  const parsed = parsePasswordHash(stored);
  if (!parsed || typeof password !== "string") return false;
  const got = scryptSync(password.normalize("NFKC"), parsed.salt, parsed.hash.length, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
    maxmem: MAX_MEM,
  });
  return timingSafeEqual(got, parsed.hash);
}
