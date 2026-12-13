import { describe, expect, it, vi } from "vitest";
// The wizard's copy (plain Node, no dependencies) makes the hashes the app checks.
import { hashPassword, verifyPassword } from "../../../../scripts/setup/password.mjs";

vi.mock("server-only", () => ({}));
const { checkCredentials, parsePasswordHash, recordFailure, tooManyTries, clearFailures } =
  await import("./password");

const hash = hashPassword("correct horse battery");
const expected = { username: "michael", passwordHash: hash };

describe("password sign-in", () => {
  it("stores a hash in a form .env.local keeps as is", () => {
    expect(hash).toMatch(/^scrypt:65536:8:1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    expect(hash).not.toContain("correct horse");
    expect(hashPassword("correct horse battery")).not.toBe(hash); // salted
    expect(parsePasswordHash(hash)).not.toBeNull();
  });

  it("accepts the right user name and password, and the wizard agrees", async () => {
    expect(await checkCredentials("michael", "correct horse battery", expected)).toBe(true);
    expect(await checkCredentials(" Michael ", "correct horse battery", expected)).toBe(true);
    expect(verifyPassword("correct horse battery", hash)).toBe(true);
  });

  it("refuses a wrong password, a wrong name, or an empty password", async () => {
    expect(await checkCredentials("michael", "correct horse", expected)).toBe(false);
    expect(await checkCredentials("someone", "correct horse battery", expected)).toBe(false);
    expect(await checkCredentials("michael", "", expected)).toBe(false);
    expect(verifyPassword("nope", hash)).toBe(false);
  });

  it("refuses everything when the saved hash is malformed or a plain password", async () => {
    for (const bad of ["", "hunter22", "scrypt:1:8:1:aa:bb", "scrypt:65536:8:1::", "bcrypt:x"]) {
      expect(parsePasswordHash(bad)).toBeNull();
      expect(
        await checkCredentials("michael", bad, { username: "michael", passwordHash: bad }),
      ).toBe(false);
    }
  });

  it("locks an address out after 10 wrong tries for 15 minutes", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) recordFailure("1.2.3.4", t0 + i);
    expect(tooManyTries("1.2.3.4", t0 + 10)).toBe(false);
    recordFailure("1.2.3.4", t0 + 10);
    expect(tooManyTries("1.2.3.4", t0 + 11)).toBe(true);
    expect(tooManyTries("5.6.7.8", t0 + 11)).toBe(false);
    expect(tooManyTries("1.2.3.4", t0 + 15 * 60 * 1000 + 11)).toBe(false);
    recordFailure("1.2.3.4", t0);
    clearFailures("1.2.3.4");
    expect(tooManyTries("1.2.3.4", t0 + 12)).toBe(false);
  });
});
