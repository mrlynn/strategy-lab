import { LEARNING_EXAMPLES } from "@strategy-lab/engine";
import { describe, expect, it } from "vitest";
import {
  CODE_PREFIX,
  NEUTRAL_STARTING_MONEY,
  checkShared,
  extractCode,
  fileNameFor,
  linkOrigin,
  readShared,
  shareLink,
  toFileText,
  toShareCode,
  toShared,
} from "./strategy-share";

const example = LEARNING_EXAMPLES[0]!;
const mine = {
  ...example.spec,
  portfolio: { ...example.spec.portfolio, initialCapital: 437_123 },
};

describe("strategy sharing", () => {
  it("shares only the rules, a name, and notes only when asked", () => {
    const withExtras = { ...mine, _id: "abc", runs: [1], secret: "x" } as unknown as typeof mine;
    const s = toShared({ name: "Golden cross", notes: "my account at Bank", spec: withExtras });
    expect(s.notes).toBeUndefined();
    expect(s.spec.portfolio.initialCapital).toBe(NEUTRAL_STARTING_MONEY);
    expect(JSON.stringify(s)).not.toMatch(/437123|_id|runs|secret|Bank/);
    expect(toShared({ name: "x", notes: " idea ", includeNotes: true, spec: mine }).notes).toBe(
      "idea",
    );
  });

  it("round-trips through a share code and a link", async () => {
    const s = toShared({ name: "Golden cross", notes: "why", includeNotes: true, spec: mine });
    const code = await toShareCode(s);
    expect(code.startsWith(CODE_PREFIX)).toBe(true);
    const viaCode = await readShared(code);
    expect(viaCode).toMatchObject({ ok: true, strategy: s });
    const viaLink = await readShared(shareLink(code));
    expect(viaLink).toMatchObject({ ok: true, strategy: s });
    expect(await readShared(toFileText(s))).toMatchObject({ ok: true, strategy: s });
  });

  it("accepts a bare strategy JSON from the editor's JSON tab", async () => {
    const r = await readShared(JSON.stringify(example.spec));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.strategy.name).toBe("Shared strategy");
  });

  it("drops unknown parts and refuses odd key names", () => {
    const r = checkShared({ ...toShared({ name: "a", spec: mine }), extra: 1 });
    expect(r.ok).toBe(true);
    const spec = { ...mine, junk: { deep: true } };
    const r2 = checkShared({
      strategyLab: "strategy-lab/strategy",
      formatVersion: 1,
      name: "a",
      spec,
    });
    expect(r2.ok && "junk" in r2.strategy.spec).toBe(false);
    for (const bad of ['{"$where":1}', '{"__proto__":{"x":1}}', '{"a.b":1}']) {
      const r3 = checkShared({
        strategyLab: "strategy-lab/strategy",
        formatVersion: 1,
        name: "a",
        spec: { ...mine, indicators: JSON.parse(bad) },
      });
      expect(r3.ok).toBe(false);
    }
  });

  it("refuses rules that don't validate, with the validator's words", () => {
    const r = checkShared({ ...mine, rules: { entry: [], exit: [] } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems?.[0]?.path).toBe("rules.entry");
  });

  it("refuses look-ahead, newer formats, junk and huge input", async () => {
    const ahead = {
      ...mine,
      rules: {
        entry: [{ op: "gt", left: { price: "close", offset: -1 }, right: { const: 1 } }],
        exit: [],
      },
    };
    expect(checkShared(ahead).ok).toBe(false);
    expect(
      checkShared({ strategyLab: "strategy-lab/strategy", formatVersion: 2, spec: mine }),
    ).toMatchObject({ ok: false });
    expect((await readShared("hello")).ok).toBe(false);
    expect((await readShared("SL1.!!!")).ok).toBe(false);
    expect((await readShared("SL1.AAAA")).ok).toBe(false);
    expect((await readShared(`{"a":"${"x".repeat(40_000)}"}`)).ok).toBe(false);
    let deep: unknown = 1;
    for (let i = 0; i < 40; i++) deep = [deep];
    expect(checkShared(deep).ok).toBe(false);
  });

  it("refuses a code that unpacks to something huge (zip bomb)", async () => {
    const big = new TextEncoder().encode(`{"a":"${" ".repeat(5_000_000)}"}`);
    const zipped = new Uint8Array(
      await new Response(
        new Blob([big]).stream().pipeThrough(new CompressionStream("deflate-raw")),
      ).arrayBuffer(),
    );
    let bin = "";
    for (const b of zipped) bin += String.fromCharCode(b);
    const code = CODE_PREFIX + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const r = await readShared(code);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toMatch(/bigger/);
  });

  it("cleans names and makes file names and link addresses", () => {
    expect(toShared({ name: "  Bad\u202Ename\u0007 ", spec: mine }).name).toBe("Badname");
    expect(fileNameFor("Golden cross (2)!")).toBe("golden-cross-2.strategy.json");
    expect(linkOrigin("http://127.0.0.1:3000/strategies/1")).toBe("http://localhost:3000");
    expect(linkOrigin("http://192.168.1.20:3001/")).toBe("http://localhost:3000");
    expect(extractCode("see http://localhost:3000/strategies/import#SL1.abc_-")).toBe("SL1.abc_-");
    expect(extractCode("SL1.ab c\n d")).toBe("SL1.abcd");
  });
});
