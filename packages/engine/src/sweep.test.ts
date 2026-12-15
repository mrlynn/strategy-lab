import type { StrategySpec, SweepCell } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { SMA_CROSS_EXAMPLE } from "./examples";
import { validateStrategy } from "./spec/validate";
import {
  axisValues,
  findKnobs,
  parameterize,
  rankAgreement,
  readGrid,
  runSweep,
  settingsGrid,
  walkForward,
} from "./sweep";
import type { RawBar } from "./types";

/** Weekdays from 2016-01-04, a wavy, slowly rising price path (deterministic). */
function path(n: number, seed = 7, from = "2016-01-04"): RawBar[] {
  const out: RawBar[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  let p = 100;
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) {
      const i = out.length;
      const o = p;
      p = p * (1 + 0.0003 + 0.012 * Math.sin(i / 40) * 0.2 + rand() * 0.02);
      out.push({
        date: d.toISOString().slice(0, 10),
        o,
        h: Math.max(o, p) * 1.003,
        l: Math.min(o, p) * 0.997,
        c: p,
        v: 1_000_000,
      });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const YEARS = 252;

const TYPED_IN: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY"] },
  indicators: {
    trend: { type: "sma", source: "close", period: 100 },
    rsi: { type: "rsi", period: 5 },
  },
  rules: {
    entry: [
      { op: "gt", left: { price: "close" }, right: { ref: "trend" } },
      { op: "lt", left: { ref: "rsi" }, right: { const: 30 } },
    ],
    exit: [{ op: "gt", left: { ref: "rsi" }, right: { const: 70 } }],
  },
  stops: { stopLoss: { type: "percent", value: 8 }, timeStop: { maxBars: 10 } },
  sizing: { type: "percentEquity", value: 95, rounding: "whole" },
  portfolio: { initialCapital: 100_000, maxPositions: 1 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

describe("knobs", () => {
  it("offers declared parameters with their ranges", () => {
    const knobs = findKnobs(SMA_CROSS_EXAMPLE);
    expect(knobs.map((k) => k.key)).toEqual(["fast", "slow"]);
    expect(knobs[0]).toMatchObject({ default: 20, min: 5, max: 100, step: 5, integer: true });
  });

  it("finds numbers typed straight into the rules", () => {
    const keys = findKnobs(TYPED_IN).map((k) => k.key);
    expect(keys).toEqual([
      "ind:trend:period",
      "ind:rsi:period",
      "stop:stopLoss",
      "stop:timeStop",
      "rule:entry.1:right",
      "rule:exit.0:right",
    ]);
    const rsiLevel = findKnobs(TYPED_IN).find((k) => k.key === "rule:entry.1:right")!;
    expect(rsiLevel).toMatchObject({ default: 30, min: 15, max: 45, step: 5, kind: "level" });
  });

  it("turns chosen numbers into parameters and keeps the spec valid", () => {
    const spec = parameterize(TYPED_IN, [
      { key: "ind:trend:period", values: [50, 100, 150] },
      { key: "rule:entry.1:right", values: [20, 30] },
    ]);
    expect(spec.indicators.trend).toMatchObject({ period: { param: "ind:trend:period" } });
    expect(spec.rules.entry[1]).toMatchObject({ right: { param: "rule:entry.1:right" } });
    expect(spec.parameters!["ind:trend:period"]).toMatchObject({ default: 100, min: 50, max: 150 });
    expect(validateStrategy(spec).ok).toBe(true);
    // The original is untouched.
    expect(TYPED_IN.indicators.trend).toMatchObject({ period: 100 });
  });

  it("lists values along a side", () => {
    expect(axisValues(10, 30, 5, true)).toEqual([10, 15, 20, 25, 30]);
    expect(axisValues(1, 100, 1, true)).toHaveLength(12);
    expect(axisValues(0.5, 1.5, 0.25, false)).toEqual([0.5, 0.75, 1, 1.25, 1.5]);
  });
});

describe("settings grid", () => {
  const spy = path(6 * YEARS);
  const base = {
    spec: SMA_CROSS_EXAMPLE,
    bars: { SPY: spy },
    actions: [],
    range: { start: "2016-06-01", end: spy.at(-1)!.date },
  };

  it("runs one backtest per square, the as-written square matching a plain run", () => {
    const out = runSweep({
      ...base,
      x: { key: "fast", values: [10, 20, 30] },
      y: { key: "slow", values: [50, 100] },
    });
    expect(out.cells).toHaveLength(6);
    expect(out.runs).toBe(7);
    const plain = runBacktest({ ...base, outOfSampleStart: out.outOfSampleStart });
    const cell = out.cells.find((c) => c.x === 20 && c.y === 50)!;
    expect(cell.full!.totalReturn).toBeCloseTo(plain.metrics.full.totalReturn, 10);
    expect(cell.test!.cagr).toBeCloseTo(plain.metrics.outOfSample!.cagr!, 10);
    expect(out.asWritten).toEqual({ x: 20, y: 50 });
  });

  it("refuses grids that are too big", () => {
    const many = Array.from({ length: 12 }, (_, i) => 5 + i);
    expect(() =>
      runSweep({
        ...base,
        x: { key: "fast", values: many },
        y: { key: "slow", values: [...many, 99] },
      }),
    ).toThrow(/at most 12/);
  });

  it("builds the whole report", () => {
    const knobs = findKnobs(SMA_CROSS_EXAMPLE);
    const r = settingsGrid({
      ...base,
      x: { key: "fast", values: [10, 20, 30] },
      y: { key: "slow", values: [50, 100] },
      xKnob: knobs[0]!,
      yKnob: knobs[1]!,
      walkForward: { trainYears: 2, pickBy: "growth" },
    });
    expect(r.grid.headline).toBeTruthy();
    expect(r.walkForward!.folds.map((f) => f.label)).toEqual(["2019", "2020", "2021 (so far)"]);
    expect(r.walkForward!.curve.length).toBeGreaterThan(100);
  });
});

describe("walk-forward", () => {
  const dates = (() => {
    const out: string[] = [];
    const d = new Date("2016-01-04T00:00:00Z");
    while (out.length < 4 * YEARS) {
      if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  })();
  const grow = (daily: (i: number) => number) => {
    let v = 100;
    return dates.map((_, i) => (v *= 1 + daily(i)));
  };
  const year = (i: number) => Number(dates[i]!.slice(0, 4));
  const cell = (x: number): SweepCell => ({ x, y: null, full: null, practice: null, test: null });
  // Setting 1 wins in even years, setting 2 in odd years: the past is a bad guide.
  const one = grow((i) => (year(i) % 2 === 0 ? 0.001 : -0.0005));
  const two = grow((i) => (year(i) % 2 === 1 ? 0.001 : -0.0005));
  const hold = grow(() => 0.0002);
  const args = {
    dates,
    cells: [cell(1), cell(2)],
    curves: [one, two],
    asWritten: { x: 1, y: null },
    asWrittenCurve: one,
    benchmarkCurve: hold,
    initialCapital: 100,
    options: { trainYears: 1, pickBy: "growth" as const },
    describe: (c: { x: number }) => `setting ${c.x}`,
    benchmarkSymbol: "SPY",
  };

  it("picks from the year before and counts only the year after", () => {
    const r = walkForward(args);
    if ("skipped" in r) throw new Error(r.skipped);
    expect(r.folds.map((f) => [f.label, f.pick.x])).toEqual([
      ["2017", 1], // 2016 (even) favoured setting 1
      ["2018", 2],
      ["2019 (so far)", 1],
    ]);
    // Every pick was wrong, so every test year lost money.
    for (const f of r.folds) expect(f.testReturn).toBeLessThan(0);
    expect(r.level).toBe("warning");
    expect(r.annual.hindsight!).toBeGreaterThan(r.annual.walkForward!);
    expect(r.switches).toBe(2);
  });

  it("never reads the year it trades", () => {
    const before = walkForward(args);
    // Change only 2019's prices for setting 2: the 2019 pick must not move.
    const changed = two.map((v, i) => (year(i) === 2019 ? v * 50 : v));
    const after = walkForward({ ...args, curves: [one, changed] });
    if ("skipped" in before || "skipped" in after) throw new Error("skipped");
    expect(after.folds.map((f) => f.pick)).toEqual(before.folds.map((f) => f.pick));
  });

  it("says why when there's too little history", () => {
    const r = walkForward({ ...args, options: { trainYears: 5, pickBy: "steady" } });
    expect(r).toHaveProperty("skipped");
  });
});

describe("reading the grid", () => {
  const stats = (cagr: number) => ({
    totalReturn: cagr,
    cagr,
    maxDrawdown: -0.1,
    sharpe: 1,
    tradeCount: 20,
  });
  const xs = [1, 2, 3, 4, 5];

  it("calls a lone peak that collapses a warning", () => {
    const cells: SweepCell[] = xs.map((x) => ({
      x,
      y: null,
      full: null,
      practice: stats(x === 3 ? 0.4 : 0.02),
      test: stats(x === 3 ? -0.05 : 0.03),
    }));
    const r = readGrid({
      cells,
      xValues: xs,
      yValues: null,
      asWritten: { x: 1, y: null },
      benchmarkTest: stats(0.08),
      benchmarkSymbol: "SPY",
      describe: (c) => String(c.x),
    });
    expect(r.level).toBe("warning");
    expect(r.bestPractice).toEqual({ x: 3, y: null });
    expect(r.neighbourShare!).toBeLessThan(0.6);
  });

  it("calls a broad hill that holds up good", () => {
    const cells: SweepCell[] = xs.map((x) => ({
      x,
      y: null,
      full: null,
      practice: stats(0.1 - Math.abs(x - 3) * 0.01),
      test: stats(0.08 - Math.abs(x - 3) * 0.01),
    }));
    const r = readGrid({
      cells,
      xValues: xs,
      yValues: null,
      asWritten: { x: 3, y: null },
      benchmarkTest: stats(0.05),
      benchmarkSymbol: "SPY",
      describe: (c) => String(c.x),
    });
    expect(r.level).toBe("good");
    expect(r.agreement!).toBeGreaterThan(0.5);
  });

  it("ranks agreement", () => {
    expect(rankAgreement([1, 2, 3, 4], [10, 20, 30, 40])).toBeCloseTo(1);
    expect(rankAgreement([1, 2, 3, 4], [40, 30, 20, 10])).toBeCloseTo(-1);
    expect(rankAgreement([1, 2], [1, 2])).toBeNull();
  });
});
