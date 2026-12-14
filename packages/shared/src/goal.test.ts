import { describe, expect, it } from "vitest";
import { DEFAULT_MIX_SPLITS, normalizeGoal, normalizeMix } from "./goal";

describe("normalizeMix", () => {
  it("keeps null as null so the page can suggest picks", () => {
    expect(normalizeMix(null)).toBeNull();
    expect(normalizeGoal({ start: 40_000 }).mix).toBeNull();
  });

  it("cleans picks: upper case, unique, no SPY, at most 6", () => {
    const m = normalizeMix({
      picks: ["nvda", "NVDA", "spy", "bad ticker", "a", "b", "c", "d", "e", "f"],
    })!;
    expect(m.picks).toEqual(["NVDA", "A", "B", "C", "D", "E"]);
  });

  it("rounds splits to 5%, clamps, drops repeats, keeps at most 4", () => {
    const m = normalizeMix({ picks: [], splits: [72, 70, 130, -10, 33, 50] })!;
    expect(m.splits).toEqual([70, 100, 0, 35]);
  });

  it("falls back to the default splits", () => {
    expect(normalizeMix({ picks: ["MSFT"] })!.splits).toEqual(DEFAULT_MIX_SPLITS);
  });
});
