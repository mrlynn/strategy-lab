import { describe, expect, it } from "vitest";
import {
  aggregateBars,
  applyLiveTrade,
  checkLiveAlert,
  dayPnl,
  describeLiveAlert,
  expectedVolumeShare,
  lossLimitState,
  normalizeDesk,
  positionSize,
  relativeVolume,
  runScan,
  scanRow,
  sessionFraction,
  sessionSummary,
  tradingDate,
  vwapLine,
  DEFAULT_DESK,
  type IntradayBar,
  type ScanInput,
} from "./intraday";
import { nyTimeToMs, type TradingDay } from "./live-quotes";

const THU: TradingDay = { date: "2026-12-10", open: "09:30", close: "16:00" };
const at = (hhmm: string, date = "2026-12-10") => nyTimeToMs(date, hhmm);
const bar = (t: number, o: number, h: number, l: number, c: number, v: number): IntradayBar => ({
  t,
  o,
  h,
  l,
  c,
  v,
});

describe("candles", () => {
  it("merges 1-minute candles into 5-minute ones", () => {
    const ones = [0, 1, 2, 3, 4, 5].map((i) =>
      bar(at("09:30") + i * 60_000, 10 + i, 11 + i, 9 + i, 10.5 + i, 100),
    );
    const fives = aggregateBars(ones, 5);
    expect(fives).toHaveLength(2);
    expect(fives[0]).toEqual({ t: at("09:30"), o: 10, h: 15, l: 9, c: 14.5, v: 500 });
    expect(fives[1]).toMatchObject({ t: at("09:35"), o: 15, c: 15.5, v: 100 });
  });

  it("folds live trades into the last candle or opens a new one", () => {
    const bars = [bar(at("09:30"), 10, 10.5, 9.8, 10.2, 1000)];
    const same = applyLiveTrade(bars, { price: 10.9, time: at("09:30") + 30_000 }, 1);
    expect(same).toEqual([{ ...bars[0]!, c: 10.9, h: 10.9 }]);
    const next = applyLiveTrade(same, { price: 10.7, time: at("09:31") + 5_000 }, 1);
    expect(next.at(-1)).toEqual({ t: at("09:31"), o: 10.7, h: 10.7, l: 10.7, c: 10.7, v: 0 });
    expect(applyLiveTrade(next, { price: 99, time: at("09:29") }, 1)).toBe(next);
  });
});

describe("VWAP", () => {
  it("averages the price paid, weighted by volume, from the opening bell", () => {
    const bars = [
      bar(at("09:00"), 50, 50, 50, 50, 999), // pre-market: not counted
      bar(at("09:30"), 10, 12, 8, 10, 100), // typical 10
      bar(at("09:31"), 10, 22, 18, 20, 300), // typical 20
    ];
    const v = vwapLine(bars);
    expect(v[0]).toBeNull();
    expect(v[1]).toBeCloseTo(10);
    expect(v[2]).toBeCloseTo((10 * 100 + 20 * 300) / 400);
  });

  it("starts over each day", () => {
    const bars = [
      bar(at("15:59", "2026-12-09"), 10, 10, 10, 10, 100),
      bar(at("09:30"), 20, 20, 20, 20, 100),
    ];
    expect(vwapLine(bars)).toEqual([10, 20]);
  });

  it("sums the latest session", () => {
    const bars = [
      bar(at("09:30"), 10, 12, 9, 11, 100),
      bar(at("09:31"), 11, 13, 10, 12, 50),
      bar(at("16:30"), 12, 20, 12, 12, 10), // after hours: ignored
    ];
    expect(sessionSummary(bars)).toEqual({
      date: "2026-12-10",
      open: 10,
      high: 13,
      low: 9,
      volume: 150,
    });
  });
});

describe("relative volume", () => {
  it("expects more volume early in the day than a straight line would", () => {
    expect(expectedVolumeShare(0)).toBe(0);
    expect(expectedVolumeShare(1)).toBe(1);
    expect(expectedVolumeShare(0.5)).toBeGreaterThan(0.45);
    expect(sessionFraction(at("12:45"), THU)).toBeCloseTo(0.5);
    expect(sessionFraction(at("08:00"), THU)).toBe(0);
  });

  it("compares with what normally trades by this time", () => {
    // Half the day gone: about half a day's volume is normal.
    const share = expectedVolumeShare(0.5);
    expect(relativeVolume(1_000_000 * share * 3, 1_000_000, 0.5)).toBeCloseTo(3);
    expect(relativeVolume(100, null, 0.5)).toBeNull();
    expect(relativeVolume(100, 1000, 0.01)).toBeNull();
  });
});

describe("scanner", () => {
  const base: ScanInput = {
    symbol: "X",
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
  };
  const rows = [
    scanRow({ ...base, symbol: "GAP", open: 105, price: 106, dayHigh: 106 }, 0.5),
    scanRow({ ...base, symbol: "DROP", open: 95, price: 94, dayLow: 94 }, 0.5),
    scanRow({ ...base, symbol: "HIGH", price: 121, dayHigh: 121 }, 0.5),
    scanRow({ ...base, symbol: "BUSY", volume: 5000 }, 0.5),
  ];

  it("works out gaps, new highs and busy stocks", () => {
    expect(rows[0]!.gapPct).toBeCloseTo(0.05);
    expect(rows[0]!.nearDayHigh).toBe(true);
    expect(rows[2]!.newHigh52).toBe(true);
    expect(rows[3]!.relVolume).toBeGreaterThan(2);
  });

  it("each scan picks and sorts its own rows", () => {
    expect(runScan(rows, "gap-up").map((r) => r.symbol)).toEqual(["GAP"]);
    expect(runScan(rows, "gap-down").map((r) => r.symbol)).toEqual(["DROP"]);
    expect(runScan(rows, "gainers").map((r) => r.symbol)).toEqual(["HIGH", "GAP"]);
    expect(runScan(rows, "new-highs").map((r) => r.symbol)).toEqual(["HIGH"]);
    expect(runScan(rows, "volume").map((r) => r.symbol)).toEqual(["BUSY"]);
  });
});

describe("live alerts", () => {
  it("price alerts also catch a spike between checks", () => {
    const spec = { kind: "price" as const, symbol: "X", direction: "above" as const, price: 105 };
    expect(checkLiveAlert(spec, { price: 104, prevClose: 100 }).hit).toBe(false);
    expect(checkLiveAlert(spec, { price: 104, prevClose: 100, minuteHigh: 105.2 }).hit).toBe(true);
    const below = { ...spec, direction: "below" as const, price: 95 };
    expect(checkLiveAlert(below, { price: 94.9, prevClose: 100 }).hit).toBe(true);
  });

  it("move alerts measure from yesterday's close", () => {
    const spec = { kind: "move" as const, symbol: "X", direction: "below" as const, pct: 0.03 };
    expect(checkLiveAlert(spec, { price: 97.5, prevClose: 100 }).hit).toBe(false);
    expect(checkLiveAlert(spec, { price: 96.9, prevClose: 100 }).hit).toBe(true);
  });

  it("VWAP alerts fire only on a cross", () => {
    const spec = { kind: "vwap" as const, symbol: "X", direction: "above" as const };
    const first = checkLiveAlert(spec, { price: 101, prevClose: 100, vwap: 100 }, null);
    expect(first).toMatchObject({ hit: false, side: "above" });
    expect(checkLiveAlert(spec, { price: 99, prevClose: 100, vwap: 100 }, "above").hit).toBe(false);
    expect(checkLiveAlert(spec, { price: 101, prevClose: 100, vwap: 100 }, "below").hit).toBe(true);
  });

  it("describes alerts in plain words", () => {
    expect(
      describeLiveAlert({ kind: "price", symbol: "NVDA", direction: "above", price: 150 }),
    ).toBe("NVDA trades at or above $150.00");
    expect(
      describeLiveAlert({ kind: "volume", symbol: "X", direction: "above", ratio: 3 }),
    ).toMatch(/3× its normal volume/);
  });
});

describe("position size", () => {
  it("sizes from the risk budget and the stop", () => {
    const r = positionSize({ account: 10_000, riskPct: 0.01, entry: 50, stop: 48 });
    if ("error" in r) throw new Error(r.error);
    // $100 risk / $2 a share = 50 shares, $2,500 = 25% of the account (at the cap).
    expect(r).toMatchObject({ side: "long", shares: 50, riskDollars: 100, positionValue: 2500 });
    expect(r.targets.map((t) => t.price)).toEqual([52, 54, 56]);
  });

  it("caps the size when the stop is very tight", () => {
    const r = positionSize({ account: 10_000, riskPct: 0.01, entry: 50, stop: 49.9 });
    if ("error" in r) throw new Error(r.error);
    expect(r.shares).toBe(50); // the 25% cap, not 1,000 shares
    expect(r.limitedBy).toBe("cap");
  });

  it("handles short sales and bad input", () => {
    const r = positionSize({ account: 10_000, riskPct: 0.02, entry: 20, stop: 21 });
    if ("error" in r) throw new Error(r.error);
    expect(r.side).toBe("short");
    expect(r.targets[0]!.price).toBe(19);
    expect(positionSize({ account: 10_000, riskPct: 0.01, entry: 20, stop: 20 })).toHaveProperty(
      "error",
    );
  });
});

describe("today's P&L and the loss limit", () => {
  const t = (side: "buy" | "sell", shares: number, price: number, time: number, symbol = "X") => ({
    id: String(time),
    symbol,
    side,
    shares,
    price,
    time,
  });

  it("adds closed trades and open ones at the live price", () => {
    const p = dayPnl(
      [t("buy", 100, 10, 1), t("buy", 100, 12, 2), t("sell", 150, 12, 3), t("buy", 10, 5, 4, "Y")],
      { X: 13, Y: 4 },
    );
    // Average cost 11: sold 150 at 12 = +150; 50 left at 13 = +100. Y: 10 × (4−5) = −10.
    expect(p.realized).toBeCloseTo(150);
    expect(p.unrealized).toBeCloseTo(90);
    expect(p.total).toBeCloseTo(240);
    expect(p.roundTrips).toBe(1);
    expect(p.symbols.find((s) => s.symbol === "X")).toMatchObject({ openShares: 50, avgCost: 11 });
  });

  it("handles a short sale and a flip", () => {
    const p = dayPnl([t("sell", 10, 20, 1), t("buy", 15, 18, 2)], { X: 19 });
    // Short 10 at 20, bought back at 18 = +20; then long 5 at 18, now 19 = +5.
    expect(p.realized).toBeCloseTo(20);
    expect(p.unrealized).toBeCloseTo(5);
  });

  it("warns at three quarters of the limit and stops at the limit", () => {
    expect(lossLimitState(50, 200).level).toBe("ok");
    expect(lossLimitState(-160, 200)).toMatchObject({ level: "warn", left: 40 });
    expect(lossLimitState(-250, 200).level).toBe("hit");
    expect(lossLimitState(-250, 0).level).toBe("ok");
  });
});

describe("trading date", () => {
  it("counts pre-market trades as today, and the small hours as yesterday", () => {
    expect(tradingDate(at("03:00"))).toBe("2026-12-09");
    expect(tradingDate(at("05:00"))).toBe("2026-12-10");
    expect(tradingDate(at("21:00"))).toBe("2026-12-10");
  });
});

describe("desk settings", () => {
  it("fills in defaults and cleans bad values", () => {
    expect(normalizeDesk(null)).toEqual(DEFAULT_DESK);
    const d = normalizeDesk({
      layout: 2,
      riskPct: 5,
      charts: [{ symbol: "nvda", timeframe: "1Min" }],
    });
    expect(d.layout).toBe(2);
    expect(d.riskPct).toBe(0.2);
    expect(d.charts[0]).toEqual({ symbol: "NVDA", timeframe: "1Min", linked: false });
    expect(d.charts).toHaveLength(4);
  });
});
