import { describe, expect, it } from "vitest";
import { growthStats, rangeStartIndex, rebase } from "./growth";

describe("growth helpers", () => {
  const dates = ["2020-01-02", "2021-01-04", "2023-06-01", "2024-01-02", "2025-01-02"];

  it("finds the start of a range counted back from the last date", () => {
    expect(rangeStartIndex(dates, "all")).toBe(0);
    expect(rangeStartIndex(dates, "1y")).toBe(3); // exactly one year back counts
    expect(rangeStartIndex(dates, "3y")).toBe(2);
    expect(rangeStartIndex(dates, "5y")).toBe(0);
  });

  it("rebases to 100 at the first available price and keeps gaps", () => {
    expect(rebase([null, 50, 75, null, 100], 0)).toEqual([null, 100, 150, null, 200]);
    expect(rebase([10, 20, 40], 1)).toEqual([100, 200]);
  });

  it("measures return and worst drop", () => {
    const s = growthStats([100, 120, 90, 150]);
    expect(s.totalReturn).toBeCloseTo(0.5);
    expect(s.maxDrawdown).toBeCloseTo(-0.25);
    expect(s.cagr).toBeNull(); // four days is too short to annualise
    expect(growthStats([null, 100])).toEqual({
      totalReturn: null,
      cagr: null,
      maxDrawdown: null,
    });
  });
});
