import { describe, expect, it } from "vitest";
import { scanRow, type ScanRow } from "@strategy-lab/shared";
import {
  breadth,
  opportunityRows,
  retainReadings,
  scanIsStale,
  stableSymbols,
  watchPreferences,
  watchSignature,
  type MarketWatchData,
} from "./market-watch-model";

function row(symbol: string, changePct: number, extra: Partial<ScanRow> = {}): ScanRow {
  return {
    ...scanRow(
      {
        symbol,
        price: 100,
        prevClose: 100,
        open: 100,
        dayHigh: 100,
        dayLow: 100,
        volume: 500,
        avgVolume: 1000,
        high52: 120,
        low52: 80,
        vwap: 100,
      },
      0.5,
    ),
    changePct,
    ...extra,
  };
}
function reading(rows: ScanRow[] = []): MarketWatchData {
  return {
    fetchedAt: 1000,
    symbol: "SPY",
    scan: {
      list: "sp500",
      rows,
      phase: "open",
      day: "2026-12-11",
      fraction: 0.5,
      asOf: 1000,
      universe: 500,
    },
    macro: [],
    calendar: [],
    econRunsOut: false,
    headlines: [],
    earningsUpdatedAt: null,
    problems: [],
  };
}
describe("Market Watch preferences", () => {
  it("restores a saved workspace and limits subscription symbols", () => {
    const restored = watchPreferences({
      symbol: "BRK.B",
      benchmark: "QQQ",
      timeframe: "15Min",
      layout: "quiet",
      filter: "volume",
      autoBriefing: true,
      watch: ["AAPL", "AAPL", "bad symbol", ...Array.from({ length: 20 }, (_, n) => `A${n}`)],
    });
    expect(restored).toMatchObject({
      symbol: "BRK.B",
      benchmark: "QQQ",
      timeframe: "15Min",
      layout: "quiet",
      filter: "volume",
      autoBriefing: true,
    });
    expect(restored.watch).toHaveLength(12);
    expect(new Set(restored.watch).size).toBe(12);
    expect(restored.watch).not.toContain("bad symbol");
  });
  it("recovers from invalid saved values without enabling automatic AI", () => {
    expect(
      watchPreferences(
        {
          symbol: "<script>",
          benchmark: "xxx",
          timeframe: "x",
          watch: false,
          autoBriefing: "true",
        },
        ["AAPL", "NVDA"],
      ),
    ).toEqual({
      symbol: "SPY",
      benchmark: "SPY",
      timeframe: "5Min",
      layout: "active",
      filter: "movers",
      watch: ["AAPL", "NVDA"],
      autoBriefing: false,
    });
    expect(watchPreferences(null, [])).toMatchObject({ watch: [] });
  });
});
it("computes breadth only from covered, valid prices and keeps missing VWAP out of its denominator", () => {
  expect(
    breadth([
      row("UP", 0.02, { aboveVwap: true, newHigh52: true }),
      row("DOWN", -0.01, { aboveVwap: false, newLow52: true }),
      row("FLAT", 0, { aboveVwap: null }),
      row("MISSING", NaN),
      row("INVALID", 0, { price: Infinity }),
      row("ZERO", 0, { price: 0 }),
    ]),
  ).toEqual({
    total: 3,
    advancing: 1,
    declining: 1,
    unchanged: 1,
    newHighs: 1,
    newLows: 1,
    aboveVwap: 1,
    withVwap: 2,
  });
});
it("ranks gainers and decliners by magnitude, filters missing metrics and does not mutate feed rows", () => {
  const rows = [
    row("UP", 0.03, { gapPct: 0.01, relVolume: 2, nearDayHigh: false }),
    row("DOWN", -0.05, { gapPct: -0.06, relVolume: 1, nearDayHigh: false }),
    row("HIGH", 0.02, { gapPct: null, relVolume: null, nearDayHigh: true }),
  ];
  expect(opportunityRows(rows, "movers").map((r) => r.symbol)).toEqual(["DOWN", "UP", "HIGH"]);
  expect(opportunityRows(rows, "volume").map((r) => r.symbol)).toEqual(["UP", "DOWN"]);
  expect(opportunityRows(rows, "gaps").map((r) => r.symbol)).toEqual(["DOWN", "UP"]);
  expect(opportunityRows(rows, "highs").map((r) => r.symbol)).toEqual(["HIGH"]);
  expect(rows.map((r) => r.symbol)).toEqual(["UP", "DOWN", "HIGH"]);
});
it("retains row positions between updates while admitting new leaders", () => {
  expect(stableSymbols(["UP", "DOWN", "GONE"], ["NEW", "DOWN", "UP"])).toEqual([
    "UP",
    "DOWN",
    "NEW",
  ]);
});
it("ignores tiny price changes, but notices a whole percentage point or a new selected headline", () => {
  const first = reading([row("UP", 0.031)]);
  expect(watchSignature(reading([row("UP", 0.039)]))).toBe(watchSignature(first));
  expect(watchSignature(reading([row("UP", 0.041)]))).not.toBe(watchSignature(first));
  expect(
    watchSignature({
      ...first,
      headlines: [
        {
          id: "new",
          symbols: ["SPY"],
          headline: "News",
          url: "https://example.com",
          at: "2026-12-11",
          outlet: "Example",
        },
      ],
    }),
  ).not.toBe(watchSignature(first));
});
it("marks scan retrievals stale using the session cadence", () => {
  const scan = reading().scan!;
  expect(scanIsStale(scan, 90000)).toBe(false);
  expect(scanIsStale(scan, 92000)).toBe(true);
  expect(scanIsStale({ ...scan, phase: "closed" }, 600000)).toBe(false);
  expect(scanIsStale({ ...scan, phase: "closed" }, 722000)).toBe(true);
  expect(scanIsStale(null, 100000)).toBe(false);
});
it("retains the last dated data during partial outages without leaking another selection's headlines", () => {
  const first = {
    ...reading([row("UP", 0.03)]),
    earningsUpdatedAt: "2026-12-11",
    headlines: [
      {
        id: "old",
        symbols: ["SPY"],
        headline: "Old",
        url: "https://example.com",
        at: "2026-12-11",
        outlet: "Example",
      },
    ],
  };
  const failed = {
    ...reading(),
    fetchedAt: 2000,
    scan: null,
    problems: [
      "Stored macro data and calendar could not refresh.",
      "Stored headlines could not refresh.",
    ],
  };
  const retained = retainReadings(first, failed);
  expect(retained.scan).toBe(first.scan);
  expect(retained.headlines).toEqual(first.headlines);
  expect(retained.earningsUpdatedAt).toBe(first.earningsUpdatedAt);
  expect(retained.fetchedAt).toBe(2000);
  expect(retainReadings(first, { ...failed, symbol: "NVDA" }).headlines).toEqual([]);
  expect(retainReadings(first, reading()).headlines).toEqual([]);
});
