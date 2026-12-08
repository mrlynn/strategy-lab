import type { StrategySpec } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { defaultOutOfSampleStart, runBacktest, type BacktestInput } from "./backtest";
import { dailyTraceCsv, tradesCsv } from "./csv";
import { SMA_CROSS_EXAMPLE } from "./examples";
import { computeMetrics } from "./metrics";
import { validateStrategy } from "./spec/validate";
import type { RawBar } from "./types";

/** Consecutive weekdays from 2020-01-06 (a Monday). */
function days(n: number): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(2020, 0, 6));
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function bars(rows: [open: number, close: number][]): RawBar[] {
  const ds = days(rows.length);
  return rows.map(([o, c], i) => ({
    date: ds[i]!,
    o,
    h: Math.max(o, c),
    l: Math.min(o, c),
    c,
    v: 1_000_000,
  }));
}

const threshold = (over: Partial<StrategySpec> = {}): StrategySpec => ({
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY"] },
  indicators: {},
  rules: {
    entry: [{ op: "gt", left: { price: "close" }, right: { const: 105 } }],
    exit: [{ op: "lt", left: { price: "close" }, right: { const: 100 } }],
  },
  sizing: { type: "percentEquity", value: 95 },
  portfolio: { initialCapital: 100_000, maxPositions: 1 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
  ...over,
});

describe("runBacktest: fills, costs and timing (hand-checked)", () => {
  const data = bars([
    [100, 100], // day 1
    [101, 106], // day 2: close 106 > 105 -> buy signal
    [107, 108], // day 3: buy fills at the open
    [104, 99], //  day 4: close 99 < 100 -> sell signal
    [98, 97], //   day 5: sell fills at the open
    [97, 97], //   day 6
  ]);
  const input: BacktestInput = {
    spec: threshold(),
    bars: { SPY: data },
    actions: [],
    range: { start: data[0]!.date, end: data.at(-1)!.date },
  };
  const r = runBacktest(input);

  it("decides at the close and fills at the next open, with slippage and commission", () => {
    expect(r.trades).toHaveLength(1);
    const t = r.trades[0]!;
    // Size from the signal day's close: floor(100,000 × 95% / 106) = 896 shares.
    expect(t.shares).toBe(896);
    expect(t.entry.signalDate).toBe(data[1]!.date);
    expect(t.entry.date).toBe(data[2]!.date);
    expect(t.entry.price).toBeCloseTo(107 * 1.0005, 10); // 107.0535
    expect(t.entry.commission).toBe(1);
    expect(t.exit!.signalDate).toBe(data[3]!.date);
    expect(t.exit!.date).toBe(data[4]!.date);
    expect(t.exit!.price).toBeCloseTo(98 * 0.9995, 10); // 97.951
    expect(t.exit!.reason).toBe("rule");
    // cost 896 × 107.0535 + 1 = 95,920.936; proceeds 896 × 97.951 − 1 = 87,763.096
    expect(t.pnl).toBeCloseTo(87_763.096 - 95_920.936, 6);
    expect(t.pnlPct).toBeCloseTo(t.pnl / 95_920.936, 10);
  });

  it("keeps the account in step: cash plus shares at the close", () => {
    const day3 = r.equity[2]!;
    expect(day3.cash).toBeCloseTo(100_000 - 95_920.936, 6);
    expect(day3.equity).toBeCloseTo(day3.cash + 896 * 108, 6);
    expect(r.equity.at(-1)!.equity).toBeCloseTo(100_000 + r.trades[0]!.pnl, 6);
    expect(r.equity.at(-1)!.positions).toBe(0);
  });

  it("explains each trade in plain English", () => {
    expect(r.trades[0]!.entry.why).toContain("closing price is above 105");
    expect(r.trades[0]!.entry.why).toContain("896 shares");
    expect(r.trades[0]!.exit!.why).toContain("closing price is below 100");
  });

  it("is deterministic", () => {
    expect(runBacktest(input)).toEqual(r);
  });

  it("exports CSVs a spreadsheet can open", () => {
    expect(tradesCsv(r).split("\n")[1]).toMatch(/^SPY,/);
    const trace = dailyTraceCsv(input, r, "SPY").trim().split("\n");
    expect(trace).toHaveLength(data.length + 1);
    expect(trace[2]).toContain("BUY next open");
  });
});

describe("no look-ahead (B3)", () => {
  it("changing future prices never changes earlier decisions", () => {
    const rows: [number, number][] = [];
    let p = 100;
    for (let i = 0; i < 300; i++) {
      p = p * (1 + Math.sin(i / 7) * 0.02);
      rows.push([p * 0.999, p]);
    }
    const base = bars(rows);
    const cut = 200;
    const altered = base.map((b, i) =>
      i > cut ? { ...b, o: b.o * 1.5, c: b.c * 0.5, h: b.h * 1.5, l: b.l * 0.5 } : b,
    );
    const spec: StrategySpec = {
      ...SMA_CROSS_EXAMPLE,
      parameters: { fast: { default: 5 }, slow: { default: 15 } },
    };
    const run = (b: RawBar[]) =>
      runBacktest({
        spec,
        bars: { SPY: b },
        actions: [],
        range: { start: b[0]!.date, end: b.at(-1)!.date },
      });
    const a = run(base);
    const b = run(altered);
    const cutDate = base[cut]!.date;
    const early = (r: typeof a) =>
      r.trades.filter((t) => t.entry.signalDate <= cutDate).map((t) => t.entry);
    expect(early(a).length).toBeGreaterThan(2);
    expect(early(b)).toEqual(early(a));
    expect(b.equity.slice(0, cut + 1)).toEqual(a.equity.slice(0, cut + 1));
  });

  it("every fill happens on a later day than its signal", () => {
    const data = bars(
      Array.from(
        { length: 120 },
        (_, i) =>
          [100 + 10 * Math.sin(i / 5), 100 + 10 * Math.sin((i + 0.5) / 5)] as [number, number],
      ),
    );
    const spec: StrategySpec = {
      ...SMA_CROSS_EXAMPLE,
      parameters: { fast: { default: 3 }, slow: { default: 8 } },
    };
    const r = runBacktest({
      spec,
      bars: { SPY: data },
      actions: [],
      range: { start: data[0]!.date, end: data.at(-1)!.date },
    });
    expect(r.trades.length).toBeGreaterThanOrEqual(3);
    for (const t of r.trades) {
      expect(t.entry.date > t.entry.signalDate).toBe(true);
      if (t.exit) expect(t.exit.date > t.exit.signalDate).toBe(true);
    }
  });
});

describe("trailing stop (spec section 11 trace)", () => {
  it("matches the worked example to the cent", () => {
    // Day N close 100 -> signal; N+1 open 101 -> fill 101.0505; closes rise to 120;
    // close 107.50 <= 108.00 -> exit signal; next open 106.80 -> fill 106.7466.
    const data = bars([
      [99, 99],
      [99.5, 100], // N: signal (close > 99.9)
      [101, 105], // N+1: buy
      [105, 112],
      [112, 120], // best close
      [119, 110], // 110 > 108, hold
      [110, 107.5], // K: 107.50 <= 108 -> sell signal
      [106.8, 106], // K+1: sell
    ]);
    const spec = threshold({
      rules: { entry: [{ op: "gt", left: { price: "close" }, right: { const: 99.9 } }], exit: [] },
      stops: { trailingStop: { type: "percent", value: 10, anchor: "highestClose" } },
      sizing: { type: "percentEquity", value: 10 },
      costs: { commission: { perTrade: 0 }, slippageBps: 5 },
    });
    const r = runBacktest({
      spec,
      bars: { SPY: data },
      actions: [],
      range: { start: data[0]!.date, end: data.at(-1)!.date },
    });
    const t = r.trades[0]!;
    expect(t.shares).toBe(100);
    expect(t.entry.price).toBeCloseTo(101.0505, 10);
    expect(t.exit!.reason).toBe("trailingStop");
    expect(t.exit!.stopLevel).toBeCloseTo(108, 10);
    expect(t.exit!.signalDate).toBe(data[6]!.date);
    expect(t.exit!.price).toBeCloseTo(106.7466, 10);
    expect(t.pnl).toBeCloseTo(569.61, 2);
    expect(t.exit!.why).toContain("Trailing stop");
  });
});

describe("splits and dividends", () => {
  it("credits dividends as cash and keeps the benchmark's total return", () => {
    const data = bars([
      [100, 100],
      [100, 106], // buy signal (adjusted close 106 × 0.98 = 103.88 > 103)
      [100, 100], // buy at 100.05
      [98, 98], //   ex-dividend $2
      [98, 98],
    ]);
    const spec = threshold({
      rules: { entry: [{ op: "gt", left: { price: "close" }, right: { const: 103 } }], exit: [] },
      stops: { timeStop: { maxBars: 100 } },
    });
    const r = runBacktest({
      spec,
      bars: { SPY: data },
      actions: [{ symbol: "SPY", exDate: data[3]!.date, type: "dividend", amount: 2 }],
      range: { start: data[0]!.date, end: data.at(-1)!.date },
    });
    const t = r.trades[0]!;
    expect(t.open).toBe(true);
    expect(t.dividends).toBeCloseTo(t.shares * 2, 10);
    expect(r.notes.some((n) => n.kind === "dividend")).toBe(true);
    // Benchmark bought day 1 at 100.05 adjusted (= 100 × 0.98 factor before the dividend).
    expect(r.equity.at(-1)!.benchmark).toBeCloseTo((100_000 * 98) / (100 * 0.98 * 1.0005), 6);
  });

  it("multiplies held shares on a split", () => {
    const data = bars([
      [100, 100],
      [100, 106], // adjusted close 26.5 > 26: buy signal (rules see adjusted prices)
      [100, 100],
      [25, 25], // 4-for-1
      [25, 25],
    ]);
    const spec = threshold({
      rules: { entry: [{ op: "gt", left: { price: "close" }, right: { const: 26 } }], exit: [] },
      stops: { timeStop: { maxBars: 100 } },
    });
    const r = runBacktest({
      spec,
      bars: { SPY: data },
      actions: [{ symbol: "SPY", exDate: data[3]!.date, type: "split", ratio: 4 }],
      range: { start: data[0]!.date, end: data.at(-1)!.date },
    });
    const t = r.trades[0]!;
    // Account value shouldn't jump on a split.
    expect(r.equity[3]!.equity).toBeCloseTo(r.equity[2]!.equity, 6);
    expect(r.notes.find((n) => n.kind === "split")!.message).toContain(
      `${t.shares / 4} shares became ${t.shares}`,
    );
  });
});

describe("in-sample / out-of-sample split (B4)", () => {
  it("defaults to the last 30% of tradable days and attributes trades by entry date", () => {
    const data = bars(
      Array.from(
        { length: 200 },
        (_, i) =>
          [100 + 10 * Math.sin(i / 6), 100 + 10 * Math.sin((i + 0.5) / 6)] as [number, number],
      ),
    );
    const spec: StrategySpec = {
      ...SMA_CROSS_EXAMPLE,
      parameters: { fast: { default: 3 }, slow: { default: 10 } },
    };
    const r = runBacktest({
      spec,
      bars: { SPY: data },
      actions: [],
      range: { start: data[0]!.date, end: data.at(-1)!.date },
    });
    // maxLookback = 10 + 1 for the crossover -> first tradable is the 11th bar.
    expect(r.firstTradableDate).toBe(data[10]!.date);
    expect(r.outOfSampleStart).toBe(data[10 + Math.floor(190 * 0.7)]!.date);
    for (const t of r.trades)
      expect(t.period).toBe(t.entry.date < r.outOfSampleStart ? "inSample" : "outOfSample");
    expect(r.metrics.inSample!.endDate < r.outOfSampleStart).toBe(true);
    expect(r.metrics.outOfSample!.startDate).toBe(r.outOfSampleStart);
    expect(r.metrics.inSample!.tradeCount + r.metrics.outOfSample!.tradeCount).toBe(
      r.metrics.full.tradeCount,
    );
    expect(r.verdict.headline.length).toBeGreaterThan(10);
  });
});

describe("computeMetrics", () => {
  it("measures drawdown, return and exposure", () => {
    const pts = [110, 120, 90, 100, 130].map((value, i) => ({
      date: `d${i}`,
      value,
      invested: i % 2 === 0,
    }));
    const m = computeMetrics(pts, 100, []);
    expect(m.totalReturn).toBeCloseTo(0.3);
    expect(m.maxDrawdown).toBeCloseTo(90 / 120 - 1);
    expect(m.longestDrawdownDays).toBe(2);
    expect(m.exposure).toBeCloseTo(0.6);
    expect(m.cagr).toBeNull(); // fewer than 20 days: too short to annualize
    expect(m.winRate).toBeNull();
  });
});

describe("validateStrategy", () => {
  it("accepts the example and computes warm-up", () => {
    const v = validateStrategy(SMA_CROSS_EXAMPLE);
    expect(v.errors).toEqual([]);
    expect(v.maxLookback).toBe(51);
  });

  it("explains mistakes in plain words", () => {
    const bad = {
      ...SMA_CROSS_EXAMPLE,
      rules: {
        entry: [{ op: "gt", left: { price: "close", offset: -1 }, right: { ref: "smaFst" } }],
        exit: [],
      },
    };
    const v = validateStrategy(bad);
    expect(v.ok).toBe(false);
    const msgs = v.errors.map((e) => `${e.path}: ${e.message}`).join("\n");
    expect(msgs).toContain("rules.entry[0].left.offset: offset can't be negative");
    expect(msgs).toContain('"smaFst" isn\'t a declared indicator. Declared: smaFast, smaSlow.');
    expect(msgs).toContain("There's no way to sell");
  });

  it("warns about breakouts that can never fire", () => {
    const v = validateStrategy({
      ...SMA_CROSS_EXAMPLE,
      indicators: { high20: { type: "highest", source: "close", period: 20 } },
      rules: {
        entry: [{ op: "gt", left: { price: "close" }, right: { ref: "high20" } }],
        exit: [{ op: "lt", left: { price: "close" }, right: { const: 1 } }],
      },
    });
    expect(v.ok).toBe(true);
    expect(v.warnings[0]!.message).toContain('"offset": 1');
  });
});

describe("defaultOutOfSampleStart", () => {
  const days = Array.from({ length: 100 }, (_, i) => `2020-01-${String(i).padStart(3, "0")}`);
  it("keeps back the last 30% by default", () => {
    expect(defaultOutOfSampleStart(days, null)).toBe(days[70]);
  });
  it("uses the share chosen in Settings", () => {
    expect(defaultOutOfSampleStart(days, null, 0.2)).toBe(days[80]);
    expect(defaultOutOfSampleStart(days, days[50]!, 0.5)).toBe(days[75]);
  });
});
