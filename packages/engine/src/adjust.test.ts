import { describe, expect, it } from "vitest";
import { adjustBars } from "./adjust";
import type { RawBar } from "./types";

const bar = (date: string, c: number, v = 1000): RawBar => ({ date, o: c, h: c, l: c, c, v });

describe("adjustBars", () => {
  it("divides prices before a split and leaves later prices alone", () => {
    const s = adjustBars(
      "X",
      [
        bar("2020-01-02", 400),
        bar("2020-01-03", 404),
        bar("2020-01-06", 101),
        bar("2020-01-07", 102),
      ],
      [{ symbol: "X", exDate: "2020-01-06", type: "split", ratio: 4 }],
    );
    expect(s.adj.c).toEqual([100, 101, 101, 102]);
    expect(s.factor).toEqual([0.25, 0.25, 1, 1]);
    expect(s.adj.v).toEqual([4000, 4000, 1000, 1000]);
    expect(s.raw.c).toEqual([400, 404, 101, 102]);
  });

  it("scales prices before a dividend by (1 - dividend / prior close)", () => {
    const s = adjustBars(
      "X",
      [bar("2020-01-02", 100), bar("2020-01-03", 98), bar("2020-01-06", 99)],
      [{ symbol: "X", exDate: "2020-01-03", type: "dividend", amount: 2 }],
    );
    // Holding through: 100 -> 98 + $2 cash = flat. Adjusted: 98 -> 98, so 0% move.
    expect(s.adj.c[0]).toBeCloseTo(98);
    expect(s.adj.c[1]).toBe(98);
  });

  it("compounds several actions and ignores other symbols and future actions", () => {
    const s = adjustBars(
      "X",
      [bar("2020-01-02", 200), bar("2020-01-03", 100), bar("2020-01-06", 50)],
      [
        { symbol: "X", exDate: "2020-01-03", type: "split", ratio: 2 },
        { symbol: "X", exDate: "2020-01-06", type: "split", ratio: 2 },
        { symbol: "Y", exDate: "2020-01-03", type: "split", ratio: 10 },
        { symbol: "X", exDate: "2021-01-01", type: "split", ratio: 3 },
      ],
    );
    expect(s.adj.c).toEqual([50, 50, 50]);
  });

  it("refuses unsorted bars", () => {
    expect(() => adjustBars("X", [bar("2020-01-03", 1), bar("2020-01-02", 1)], [])).toThrow(
      /sorted/,
    );
  });
});
