import type { Idea, IdeaCondition } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { adjustBars } from "./adjust";
import { runBacktest } from "./backtest";
import { compileIdea } from "./ideas";
import { setupReport } from "./patterns";
import { validateStrategy } from "./spec/validate";
import type { RawBar } from "./types";

function syntheticBars(seed: number, n = 900): RawBar[] {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2018, 0, 1));
  let price = 100;
  let i = 0;
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) {
      const drift =
        0.0004 + 0.012 * Math.sin((i + seed * 17) / 23) + 0.006 * Math.sin((i * 7 + seed) / 5);
      const o = price;
      price = Math.max(5, price * (1 + drift));
      out.push({
        date: d.toISOString().slice(0, 10),
        o,
        h: Math.max(o, price) * 1.004,
        l: Math.min(o, price) * 0.996,
        c: price,
        v: 1_000_000,
      });
      i++;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const base: Idea = {
  name: "Test",
  symbols: ["aapl"],
  buyWhen: [{ kind: "priceAboveAverage", days: 50 }],
  sellWhen: [{ kind: "priceBelowAverage", days: 50 }],
  stopLossPercent: null,
  trailingStopPercent: null,
  takeProfitPercent: null,
  maxDaysHeld: null,
  summary: "",
  assumptions: [],
  cannotTest: null,
};

const EVERY_KIND: IdeaCondition[] = [
  { kind: "priceAboveAverage", days: 20 },
  { kind: "priceBelowAverage", days: 20 },
  { kind: "priceCrossesAboveAverage", days: 50 },
  { kind: "priceCrossesBelowAverage", days: 50 },
  { kind: "averageCrossesAbove", fastDays: 50, slowDays: 200 },
  { kind: "averageCrossesBelow", fastDays: 200, slowDays: 50 },
  { kind: "rsiBelow", level: 30 },
  { kind: "rsiAbove", level: 70 },
  { kind: "newHigh", days: 20 },
  { kind: "newLow", days: 20 },
  { kind: "droppedPercent", percent: 5, days: 5 },
  { kind: "rosePercent", percent: 5, days: 5 },
  { kind: "macdCrossesAbove" },
  { kind: "macdCrossesBelow" },
  { kind: "belowLowerBand" },
  { kind: "aboveUpperBand" },
];

describe("compileIdea", () => {
  for (const c of EVERY_KIND) {
    it(`${c.kind} compiles to a valid strategy`, () => {
      const { spec } = compileIdea({ ...base, buyWhen: [c], sellWhen: [c] });
      const check = validateStrategy(spec);
      expect(check.errors).toEqual([]);
    });
  }

  it("uppercases tickers, benchmarks one stock against itself, and adds costs", () => {
    const { spec, notes } = compileIdea(base);
    expect(spec.universe).toEqual({ type: "symbols", symbols: ["AAPL"] });
    expect(spec.benchmark).toBe("AAPL");
    expect(spec.costs.slippageBps).toBeGreaterThan(0);
    expect(spec.execution.fillAt).toBe("nextOpen");
    expect(notes.join(" ")).toMatch(/holding AAPL/);
  });

  it("splits money across several tickers and benchmarks against SPY", () => {
    const { spec } = compileIdea({ ...base, symbols: ["AAPL", "MSFT", "AAPL"] });
    expect(spec.portfolio.maxPositions).toBe(2);
    expect(spec.benchmark).toBe("SPY");
  });

  it("adds stops and warns when nothing sells", () => {
    const withStops = compileIdea({
      ...base,
      sellWhen: [],
      trailingStopPercent: 10,
      maxDaysHeld: 20,
    });
    expect(withStops.spec.stops?.trailingStop).toMatchObject({ value: 10 });
    expect(withStops.spec.stops?.timeStop).toEqual({ maxBars: 20 });
    const never = compileIdea({ ...base, sellWhen: [] });
    expect(never.notes[0]).toMatch(/holds to the end/);
  });

  it("clamps silly numbers instead of failing", () => {
    const { spec } = compileIdea({
      ...base,
      buyWhen: [
        { kind: "rsiBelow", level: 500 },
        { kind: "priceAboveAverage", days: 0 },
      ],
    });
    expect(validateStrategy(spec).errors).toEqual([]);
  });

  it("refuses an idea with no tickers or no buy rule", () => {
    expect(() => compileIdea({ ...base, symbols: [] })).toThrow(/ticker/);
    expect(() => compileIdea({ ...base, buyWhen: [] })).toThrow(/buying/);
  });

  it("runs through the backtester", () => {
    const { spec } = compileIdea({
      ...base,
      symbols: ["AAA"],
      buyWhen: [{ kind: "rsiBelow", level: 40 }],
      sellWhen: [{ kind: "rsiAbove", level: 60 }],
      stopLossPercent: 8,
    });
    const result = runBacktest({
      spec,
      bars: { AAA: syntheticBars(1) },
      actions: [],
      range: { start: "2018-01-01", end: "2021-06-30" },
    });
    expect(result.trades.length).toBeGreaterThan(0);
    expect(result.metrics.inSample).not.toBeNull();
    expect(result.metrics.outOfSample).not.toBeNull();
  });
});

describe("setupReport", () => {
  it("needs a year of history", () => {
    expect(setupReport(adjustBars("AAA", syntheticBars(1, 200), []))).toBeNull();
  });

  it("finds setups, spaces them a month apart, and measures what followed", () => {
    const rep = setupReport(adjustBars("AAA", syntheticBars(2, 1200), []))!;
    expect(rep.asOf).toMatch(/^\d{4}-/);
    expect(rep.baseline.m1.count).toBeGreaterThan(1000);
    const rsi = rep.setups.find((s) => s.id === "rsiUnder30")!;
    expect(rsi.m1.count).toBeGreaterThan(0);
    expect(rsi.m1.upShare).toBeGreaterThanOrEqual(0);
    expect(rsi.m1.upShare).toBeLessThanOrEqual(1);
    // Starts at least a month apart: no more than one per 21 days.
    expect(rsi.m1.count).toBeLessThanOrEqual(Math.ceil(1200 / 21));
    expect(Number.isInteger(rep.streak)).toBe(true);
  });

  it("measures forward changes exactly", () => {
    // Steady 0.1% a day: every one-month change is 1.001^21 - 1.
    const bars: RawBar[] = [];
    let p = 100;
    const d = new Date(Date.UTC(2018, 0, 1));
    while (bars.length < 400) {
      if (d.getUTCDay() % 6 !== 0) {
        bars.push({ date: d.toISOString().slice(0, 10), o: p, h: p, l: p, c: p, v: 1 });
        p *= 1.001;
      }
      d.setUTCDate(d.getUTCDate() + 1);
    }
    const rep = setupReport(adjustBars("UP", bars, []))!;
    expect(rep.baseline.m1.median).toBeCloseTo(1.001 ** 21 - 1, 10);
    expect(rep.baseline.m1.upShare).toBe(1);
    expect(rep.streak).toBeGreaterThan(300);
    expect(rep.setups.find((s) => s.id === "newYearHigh")!.activeNow).toBe(true);
  });
});
