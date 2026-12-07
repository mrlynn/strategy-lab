import type { StrategySpec } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { ruleTrust, signalRows } from "./signals";
import type { RawBar } from "./types";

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
const series = (closes: number[]): RawBar[] =>
  days(closes.length).map((date, i) => ({
    date,
    o: closes[Math.max(0, i - 1)]!,
    h: Math.max(closes[i]!, closes[Math.max(0, i - 1)]!),
    l: Math.min(closes[i]!, closes[Math.max(0, i - 1)]!),
    c: closes[i]!,
    v: 1000,
  }));

const spec: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["AAA", "BBB", "CCC"] },
  indicators: {},
  rules: {
    entry: [{ op: "gt", left: { price: "close" }, right: { const: 105 } }],
    exit: [{ op: "lt", left: { price: "close" }, right: { const: 100 } }],
  },
  stops: { trailingStop: { type: "percent", value: 10, anchor: "highestClose" } },
  sizing: { type: "percentEquity", value: 30 },
  portfolio: { initialCapital: 10_000, maxPositions: 3 },
  costs: { commission: { perTrade: 0 }, slippageBps: 0 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

describe("forward mode and signal rows", () => {
  const bars = {
    AAA: series([100, 101, 102, 103, 104]), // never above 105: wait
    BBB: series([100, 106, 108, 110, 110]), // bought on day 3, still above: hold
    CCC: series([100, 101, 102, 103, 107]), // crosses 105 on the last day: buy
    SPY: series([100, 100, 101, 101, 102]),
  };
  const range = { start: "2020-01-06", end: "2020-01-10" };

  it("leaves results unchanged without forward mode", () => {
    const r = runBacktest({ spec, bars, actions: [], range });
    expect(r.endState).toBeUndefined();
    expect(r.notes.some((n) => n.kind === "orderCancelled")).toBe(false);
  });

  const r = runBacktest({ spec, bars, actions: [], range, forward: true });

  it("decides at the last close and reports the next open's orders", () => {
    const end = r.endState!;
    expect(end.asOf).toBe("2020-01-10");
    expect(end.orders.map((o) => [o.side, o.symbol])).toEqual([["buy", "CCC"]]);
    expect(end.positions.map((p) => p.symbol)).toEqual(["BBB"]);
    // Trailing stop: 10% under the best close since buying (110).
    expect(end.positions[0]!.stopLevel).toBeCloseTo(99, 6);
    expect(end.waiting.map((w) => w.symbol)).toEqual(["AAA"]);
    expect(end.waiting[0]!.blockedBy[0]).toMatch(/105/);
  });

  it("turns the end state into plain-English rows", () => {
    const rows = signalRows(spec, r, new Set(["BBB"]));
    expect(rows.map((x) => [x.symbol, x.action])).toEqual([
      ["AAA", "wait"],
      ["BBB", "hold"],
      ["CCC", "buy"],
    ]);
    expect(rows[1]!.longTerm).toBe(true);
    expect(rows[1]!.why).toMatch(/would sell if a close falls to \$99\.00/);
    expect(rows[2]!.headline).toBe("Buy at the next open");
    expect(rows[0]!.why).toMatch(/^Not a buy/);
  });

  it("reports a sell signal at the last close", () => {
    const sell = runBacktest({
      spec,
      bars: { ...bars, BBB: series([100, 106, 108, 110, 98]) },
      actions: [],
      range,
      forward: true,
    });
    const rows = signalRows(spec, sell);
    expect(rows.find((x) => x.symbol === "BBB")!.action).toBe("sell");
  });

  it("summarises trust from the test period", () => {
    const t = ruleTrust(r);
    expect(t.benchmark).toBe("SPY");
    expect(typeof t.headline).toBe("string");
  });
});
