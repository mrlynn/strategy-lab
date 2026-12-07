import type { EquityPoint } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { drawdownSeries, monthlyReturns } from "./analysis";

const pt = (date: string, equity: number, benchmark = equity): EquityPoint => ({
  date,
  equity,
  benchmark,
  cash: 0,
  positions: 0,
});

describe("drawdownSeries", () => {
  it("measures the fall from the running high", () => {
    const dd = drawdownSeries([
      pt("2020-01-01", 100),
      pt("2020-01-02", 120),
      pt("2020-01-03", 90),
      pt("2020-01-06", 130),
    ]);
    expect(dd.map((d) => d.strategy)).toEqual([0, 0, -0.25, 0]);
  });
});

describe("monthlyReturns", () => {
  it("chains month-end values and totals each year", () => {
    const rows = monthlyReturns([
      pt("2020-11-02", 100, 50),
      pt("2020-11-30", 110, 55),
      pt("2020-12-31", 99, 55),
      pt("2021-01-04", 99, 60),
      pt("2021-01-29", 108.9, 66),
    ]);
    expect(rows).toHaveLength(2);
    const [y20, y21] = rows;
    expect(y20!.months[10]).toBeCloseTo(0.1);
    expect(y20!.months[11]).toBeCloseTo(-0.1);
    expect(y20!.months[0]).toBeNull();
    expect(y20!.yearTotal).toBeCloseTo(-0.01);
    expect(y21!.months[0]).toBeCloseTo(0.1);
    expect(y21!.yearTotal).toBeCloseTo(0.1);
    expect(y21!.benchmarkTotal).toBeCloseTo(0.2);
  });
});
