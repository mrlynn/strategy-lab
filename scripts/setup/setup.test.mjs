import { describe, expect, it } from "vitest";
import {
  checkAlpaca,
  checkEmail,
  checkGitHubLogin,
  checkGitHubOAuth,
  checkGoogleOAuth,
  checkMongo,
  checkOllama,
  mongoHostPort,
  nodeMajor,
  suggestedModel,
} from "./checks.mjs";
import { formatValue, mask, mergeEnv, parseEnv } from "./envfile.mjs";

const fakeFetch = (status, body) => async () => ({
  status,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
});
const failingFetch = async () => {
  throw new Error("getaddrinfo ENOTFOUND");
};

describe("envfile", () => {
  it("parses values, quotes, comments and export", () => {
    const env = parseEnv(
      [
        "# comment",
        "A=1",
        'B="two words"',
        "C='single'",
        "D=plain # trailing comment",
        "export E=x",
        "# F=commented",
        "G=",
      ].join("\n"),
    );
    expect(env).toEqual({ A: "1", B: "two words", C: "single", D: "plain", E: "x", G: "" });
  });

  it("quotes only when needed", () => {
    expect(formatValue("mongodb://localhost:27017")).toBe("mongodb://localhost:27017");
    expect(formatValue("abc+/def=")).toBe("abc+/def=");
    expect(formatValue("has space")).toBe("'has space'");
    expect(formatValue("it's")).toBe('"it\'s"');
  });

  it("rewrites set and commented lines in place and appends the rest", () => {
    const text =
      "# header\nMONGODB_URI=\nMONGODB_DB=strategy_lab\n# AI_MODEL=qwen4:latest\nKEEP=me\n";
    const out = mergeEnv(text, {
      MONGODB_URI: "mongodb://localhost:27017",
      AI_MODEL: "gemma4:12b",
      NEW_KEY: "v",
      SKIPPED: undefined,
    });
    expect(out).toBe(
      "# header\nMONGODB_URI=mongodb://localhost:27017\nMONGODB_DB=strategy_lab\nAI_MODEL=gemma4:12b\nKEEP=me\n\n# Added by npm run setup\nNEW_KEY=v\n",
    );
    expect(parseEnv(out)).toMatchObject({ KEEP: "me", NEW_KEY: "v", AI_MODEL: "gemma4:12b" });
  });

  it("round-trips awkward secrets", () => {
    for (const secret of ['p@ss w"rd#1\\x', "it's #2", `a"b'c`, "x\\ny"]) {
      expect(parseEnv(mergeEnv("", { S: secret })).S).toBe(secret);
    }
  });

  it("never shows a whole secret", () => {
    expect(mask("")).toBe("(not set)");
    expect(mask("short")).toBe("•••••");
    expect(mask("PKABCDEFGHIJKLMN")).toBe("PKA…KLMN");
  });
});

describe("checks", () => {
  it("reads GitHub's OAuth answers", async () => {
    expect(
      (await checkGitHubOAuth("id", "s", fakeFetch(200, { error: "bad_verification_code" }))).ok,
    ).toBe(true);
    expect(
      (await checkGitHubOAuth("id", "s", fakeFetch(200, { error: "incorrect_client_credentials" })))
        .ok,
    ).toBe(false);
    expect((await checkGitHubOAuth("id", "s", failingFetch)).ok).toBe(null);
  });

  it("checks GitHub user names", async () => {
    expect((await checkGitHubLogin("not a name", fakeFetch(200, {}))).ok).toBe(false);
    expect((await checkGitHubLogin("octocat", fakeFetch(200, { name: "The Octocat" }))).ok).toBe(
      true,
    );
    expect((await checkGitHubLogin("octocat", fakeFetch(404, {}))).ok).toBe(false);
  });

  it("tells a refused Alpaca key from no network", async () => {
    expect((await checkAlpaca("k", "s", fakeFetch(200, { status: "ACTIVE" }))).ok).toBe(true);
    expect((await checkAlpaca("k", "s", fakeFetch(403, "forbidden"))).ok).toBe(false);
    expect((await checkAlpaca("k", "s", failingFetch)).ok).toBe(null);
  });

  it("lists Ollama models", async () => {
    const r = await checkOllama(undefined, fakeFetch(200, { models: [{ name: "qwen4:latest" }] }));
    expect(r).toMatchObject({ ok: true, models: ["qwen4:latest"] });
    expect((await checkOllama("http://x:1", failingFetch)).ok).toBe(false);
  });

  it("checks emails and Mongo URIs without a network", async () => {
    expect(checkEmail("me@example.com").ok).toBe(true);
    expect(checkEmail("me").ok).toBe(false);
    expect((await checkMongo("http://nope", "db", async () => ({}))).ok).toBe(false);
    expect(mongoHostPort("mongodb://u:p@db.local:27018/x")).toEqual({
      host: "db.local",
      port: 27018,
    });
    expect(mongoHostPort("mongodb+srv://c.mongodb.net")).toBe(null);
  });

  it("matches the app's model suggestions", () => {
    expect(suggestedModel(64).name).toBe("qwen4");
    expect(suggestedModel(32).name).toBe("gemma4:26b");
    expect(suggestedModel(16).name).toBe("gemma4:12b");
    expect(suggestedModel(8).name).toBe("gemma4:e4b");
    expect(nodeMajor("v22.1.0")).toBe(22);
  });
});

describe("Google sign-in check", () => {
  const id = "123-abc.apps.googleusercontent.com";
  it("passes when Google only objects to the made-up code", async () => {
    const r = await checkGoogleOAuth(id, "s", fakeFetch(400, { error: "invalid_grant" }));
    expect(r.ok).toBe(true);
  });
  it("fails on a wrong ID/secret pair or a malformed ID", async () => {
    expect((await checkGoogleOAuth(id, "s", fakeFetch(401, { error: "invalid_client" }))).ok).toBe(
      false,
    );
    expect((await checkGoogleOAuth("nope", "s", fakeFetch(400, {}))).ok).toBe(false);
  });
  it("can't tell when offline", async () => {
    expect((await checkGoogleOAuth(id, "s", failingFetch)).ok).toBe(null);
  });
});
