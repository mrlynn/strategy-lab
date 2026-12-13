import { describe, expect, it } from "vitest";
import { emailList, parseWebEnv, signInMethods } from "./env";

const secret = { AUTH_SECRET: "x".repeat(40) };
const github = { AUTH_GITHUB_ID: "id", AUTH_GITHUB_SECRET: "s", ALLOWED_GITHUB_LOGIN: "octocat" };
const google = {
  AUTH_GOOGLE_ID: "id.apps.googleusercontent.com",
  AUTH_GOOGLE_SECRET: "s",
  ALLOWED_GOOGLE_EMAIL: "Me@Example.com, other@example.com",
};
const password = { APP_USERNAME: "me", APP_PASSWORD_HASH: "scrypt:65536:8:1:abc:def" };

describe("web settings: ways to sign in", () => {
  it("keeps a GitHub-only setup working as before", () => {
    expect(signInMethods(parseWebEnv({ ...secret, ...github }))).toEqual(["github"]);
  });

  it("turns on each way only when all its settings are filled in", () => {
    expect(signInMethods(parseWebEnv({ ...secret, ...password }))).toEqual(["password"]);
    expect(signInMethods(parseWebEnv({ ...secret, ...google, ...github, ...password }))).toEqual([
      "password",
      "google",
      "github",
    ]);
    // Empty lines from .env.example count as not set.
    expect(
      signInMethods(
        parseWebEnv({ ...secret, ...password, AUTH_GOOGLE_ID: "", AUTH_GITHUB_SECRET: " " }),
      ),
    ).toEqual(["password"]);
  });

  it("refuses to start with no way to sign in", () => {
    expect(() => parseWebEnv({ ...secret })).toThrow(/No way to sign in/);
  });

  it("names what's missing from a half set-up way", () => {
    expect(() =>
      parseWebEnv({ ...secret, ...password, AUTH_GOOGLE_ID: "id", AUTH_GOOGLE_SECRET: "s" }),
    ).toThrow(/ALLOWED_GOOGLE_EMAIL.*Google sign-in is half set up/s);
  });

  it("reads several allowed emails", () => {
    expect(emailList(google.ALLOWED_GOOGLE_EMAIL)).toEqual(["me@example.com", "other@example.com"]);
    expect(emailList(undefined)).toEqual([]);
  });
});
