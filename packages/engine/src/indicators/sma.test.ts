import { describe, expect, it } from "vitest";
import { sma } from "./sma";

describe("sma", () => {
  it("is null until the window fills, then averages the trailing window", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("with period 1 returns the input", () => {
    expect(sma([5, 7, 9], 1)).toEqual([5, 7, 9]);
  });

  it("never uses a future value", () => {
    const base = [10, 11, 12, 13, 14, 15];
    const changedTail = [10, 11, 12, 13, 14, 999];
    expect(sma(base, 3).slice(0, 5)).toEqual(sma(changedTail, 3).slice(0, 5));
  });

  it("rejects bad periods and non-finite input", () => {
    expect(() => sma([1, 2], 0)).toThrow(RangeError);
    expect(() => sma([1, Number.NaN], 1)).toThrow(RangeError);
  });
});
