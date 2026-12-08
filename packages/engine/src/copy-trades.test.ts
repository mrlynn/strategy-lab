import { describe, expect, it } from "vitest";
import { adjustBars } from "./adjust";
import {
  simulateCopyTrades,
  singleTradeWhatIf,
  tradePrices,
  type CopyTradeInput,
} from "./copy-trades";
import type { RawBar } from "./types";

/** Weekday bars from 2026-01-05 (a Monday). Opens and closes follow open(i) / close(i). */
function series(symbol: string, n: number, open: (i: number) => number, close = open) {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2026, 0, 5));
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) {
      const i = out.length;
      const o = open(i);
      const c = close(i);
      out.push({
        date: d.toISOString().slice(0, 10),
        o,
        h: Math.max(o, c),
        l: Math.min(o, c),
        c,
        v: 1,
      });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return adjustBars(symbol, out, []);
}

const flat = series("SPY", 30, () => 100);
// Day i opens at 10 + i and closes at 10.5 + i.
const up = series(
  "UP",
  30,
  (i) => 10 + i,
  (i) => 10.5 + i,
);

const trade = (t: Partial<CopyTradeInput>): CopyTradeInput => ({
  symbol: "UP",
  memberKey: "a",
  type: "buy",
  tradeDate: up.dates[0]!,
  disclosedDate: up.dates[5]!,
  ...t,
});

describe("simulateCopyTrades", () => {
  it("buys at the open after the report day, never on the trade day", () => {
    const r = simulateCopyTrades({
      trades: [trade({})],
      series: new Map([["UP", up]]),
      benchmark: flat,
      start: flat.dates[0]!,
      capital: 1000,
      perBuy: 100,
      slippageBps: 0,
    });
    expect(r.buysCopied).toBe(1);
    // Filled at day 6's open (16), held to day 29's close (39.5).
    const shares = 100 / 16;
    expect(r.positions[0]!.firstBought).toBe(up.dates[6]);
    expect(r.positions[0]!.shares).toBeCloseTo(shares, 10);
    expect(r.value).toBeCloseTo(900 + shares * 39.5, 8);
    // Before the fill the pot is all cash.
    expect(r.curve[5]!.equity).toBe(1000);
    expect(r.benchmarkReturn).toBeCloseTo(0, 10);
    // The same $100 in the flat benchmark: nothing gained or lost.
    expect(r.matchedValue).toBeCloseTo(1000, 10);
  });

  it("shows what trading on their own date would have given (impossible for outsiders)", () => {
    const common = {
      trades: [trade({})],
      series: new Map([["UP", up]]),
      benchmark: flat,
      start: flat.dates[0]!,
      capital: 1000,
      perBuy: 100,
      slippageBps: 0,
    };
    const late = simulateCopyTrades(common);
    const early = simulateCopyTrades({ ...common, when: "traded" });
    expect(early.positions[0]!.firstBought).toBe(up.dates[1]);
    expect(early.value).toBeGreaterThan(late.value);
  });

  it("copies a sale only for shares bought by copying that same person", () => {
    const r = simulateCopyTrades({
      trades: [
        trade({}),
        trade({ memberKey: "b", type: "sell", disclosedDate: up.dates[8]! }), // someone else: ignored
        trade({ type: "partial-sell", disclosedDate: up.dates[10]! }), // half
        trade({ type: "sell", disclosedDate: up.dates[12]! }), // the rest
      ],
      series: new Map([["UP", up]]),
      benchmark: flat,
      start: flat.dates[0]!,
      capital: 1000,
      perBuy: 100,
      slippageBps: 0,
    });
    expect(r.sellsCopied).toBe(2);
    expect(r.positions).toHaveLength(0);
    expect(r.roundTrips).toHaveLength(2);
    const shares = 100 / 16;
    // Half sold at day 11's open (21), the rest at day 13's open (23).
    expect(r.cash).toBeCloseTo(900 + (shares / 2) * 21 + (shares / 2) * 23, 8);
  });

  it("ignores reports before the start and skips tickers without prices", () => {
    const r = simulateCopyTrades({
      trades: [trade({ disclosedDate: "2025-12-01" }), trade({ symbol: "NOPE" })],
      series: new Map([["UP", up]]),
      benchmark: flat,
      start: flat.dates[0]!,
      capital: 1000,
      perBuy: 100,
    });
    expect(r.buysCopied).toBe(0);
    expect(r.notes.join(" ")).toMatch(/NOPE/);
  });

  it("stops buying when the play money runs out", () => {
    const r = simulateCopyTrades({
      trades: [0, 1, 2].map((k) => trade({ disclosedDate: up.dates[2 + k]! })),
      series: new Map([["UP", up]]),
      benchmark: flat,
      start: flat.dates[0]!,
      capital: 150,
      perBuy: 100,
      slippageBps: 0,
    });
    // $100, then the last $50, then nothing.
    expect(r.buysCopied).toBe(2);
    expect(r.cash).toBeCloseTo(0, 10);
    expect(r.notes.join(" ")).toMatch(/Ran out of play money/);
  });

  it("lists a report from the last day as waiting for the next open", () => {
    const r = simulateCopyTrades({
      trades: [trade({ disclosedDate: up.dates.at(-1)! })],
      series: new Map([["UP", up]]),
      benchmark: flat,
      start: flat.dates[0]!,
      capital: 1000,
      perBuy: 100,
    });
    expect(r.pending).toHaveLength(1);
    expect(r.buysCopied).toBe(0);
  });
});

describe("singleTradeWhatIf", () => {
  it("values $X bought after the report and after their trade", () => {
    const w = singleTradeWhatIf(
      up,
      { symbol: "UP", tradeDate: up.dates[0]!, disclosedDate: up.dates[5]! },
      1000,
    );
    expect(w.fromDisclosure!.date).toBe(up.dates[6]);
    expect(w.fromDisclosure!.value).toBeCloseTo((1000 / 16) * 39.5, 8);
    expect(w.fromTrade!.price).toBe(11);
    expect(w.asOf).toBe(up.dates.at(-1));
  });
});

describe("tradePrices", () => {
  // Day i opens at 10 + i and closes at 10.5 + i; 2026-01-05 is day 0 (Monday).
  const s = series(
    "ABC",
    20,
    (i) => 10 + i,
    (i) => 10.5 + i,
  );

  it("prices the trade day, the report day and today, with a rough share count", () => {
    const p = tradePrices(s, {
      tradeDate: "2026-01-06", // day 1
      disclosedDate: "2026-01-13", // day 6
      amountMin: 1_001,
      amountMax: 15_000,
    });
    expect(p.traded).toEqual({ date: "2026-01-06", close: 11.5, low: 11, high: 11.5 });
    expect(p.tradedExact).toBe(true);
    expect(p.reported?.close).toBe(16.5);
    expect(p.latest?.close).toBe(29.5);
    expect(p.sinceTrade).toBeCloseTo(29.5 / 11.5 - 1);
    expect(p.sinceReport).toBeCloseTo(29.5 / 16.5 - 1);
    expect(p.shares!.low).toBeCloseTo(1_001 / 11.5);
    expect(p.shares!.high).toBeCloseTo(15_000 / 11.5);
    expect(p.shares!.mid).toBeCloseTo(8_000.5 / 11.5);
    expect(p.splitSince).toBe(false);
  });

  it("uses the Friday before a weekend trade, and nothing for dates outside the prices", () => {
    const weekend = tradePrices(s, {
      tradeDate: "2026-01-10", // Saturday -> Friday 2026-01-09, day 4
      disclosedDate: "2026-01-10",
      amountMin: 50_001,
      amountMax: null,
    });
    expect(weekend.traded?.date).toBe("2026-01-09");
    expect(weekend.tradedExact).toBe(false);
    expect(weekend.shares).toEqual({ low: 50_001 / 14.5, high: null, mid: null });
    const before = tradePrices(s, {
      tradeDate: "2025-11-01",
      disclosedDate: "2025-12-01",
      amountMin: 1_001,
      amountMax: 15_000,
    });
    expect(before.traded).toBeNull();
    expect(before.reported).toBeNull();
    expect(before.latest?.close).toBe(29.5);
    expect(
      tradePrices(undefined, {
        tradeDate: "2026-01-06",
        disclosedDate: "2026-01-13",
        amountMin: 1_001,
        amountMax: 15_000,
      }).latest,
    ).toBeNull();
  });
});
