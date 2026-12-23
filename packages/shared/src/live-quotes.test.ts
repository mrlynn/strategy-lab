import { describe, expect, it } from "vitest";
import {
  lastSettledDay,
  applyTrade,
  dropStaleExtended,
  emptyQuote,
  marketStatus,
  mergeQuote,
  nextOpenAt,
  nyClock,
  nyTimeToMs,
  quoteFromSnapshot,
  sparkIndex,
  sparkLength,
  withOfficialClose,
  withSparkBars,
  type LiveQuote,
  type TradingDay,
} from "./live-quotes";

const ny = (date: string, hhmm: string) => nyTimeToMs(date, hhmm);
const THU: TradingDay = { date: "2026-12-10", open: "09:30", close: "16:00" };

describe("New York time", () => {
  it("converts wall-clock times both ways, across daylight saving", () => {
    expect(new Date(ny("2026-12-10", "09:30")).toISOString()).toBe("2026-12-10T14:30:00.000Z");
    expect(new Date(ny("2026-07-01", "09:30")).toISOString()).toBe("2026-07-01T13:30:00.000Z");
    expect(nyClock(Date.parse("2026-12-10T21:05:00Z"))).toMatchObject({
      date: "2026-12-10",
      minutes: 16 * 60 + 5,
      weekday: 4,
    });
  });
});

describe("market status", () => {
  it("walks through a normal day", () => {
    expect(marketStatus(ny("2026-12-10", "03:00"), null)).toMatchObject({
      phase: "closed",
      sessionDay: { date: "2026-12-09" },
      nextChange: "pre",
    });
    expect(marketStatus(ny("2026-12-10", "08:00"), null).phase).toBe("pre");
    const open = marketStatus(ny("2026-12-10", "10:00"), null);
    expect(open).toMatchObject({ phase: "open", sessionDay: { date: "2026-12-10" } });
    expect(open.nextChangeAt).toBe(ny("2026-12-10", "16:00"));
    expect(marketStatus(ny("2026-12-10", "17:00"), null).phase).toBe("after");
    expect(marketStatus(ny("2026-12-10", "21:00"), null)).toMatchObject({
      phase: "closed",
      sessionDay: { date: "2026-12-10" },
    });
  });

  it("knows weekends, holidays and half days", () => {
    const sat = marketStatus(ny("2026-12-12", "12:00"), null);
    expect(sat).toMatchObject({ phase: "closed", sessionDay: { date: "2026-12-11" }, today: null });
    expect(sat.nextChangeAt).toBe(ny("2026-12-14", "04:00"));
    expect(marketStatus(ny("2026-12-25", "12:00"), null).phase).toBe("closed");
    expect(marketStatus(ny("2026-12-24", "14:00"), null).phase).toBe("after");
    expect(nextOpenAt(ny("2026-12-24", "14:00"), null)).toBe(ny("2026-12-28", "09:30"));
  });

  it("prefers the given calendar inside its range", () => {
    const cal: TradingDay[] = [
      { date: "2026-12-09", open: "09:30", close: "16:00" },
      { date: "2026-12-11", open: "09:30", close: "16:00" },
    ];
    // Pretend the 10th is a surprise closure (as for a national day of mourning).
    expect(marketStatus(ny("2026-12-10", "11:00"), cal)).toMatchObject({
      phase: "closed",
      today: null,
    });
  });
});

describe("trades into quotes", () => {
  const base = (): LiveQuote => ({ ...emptyQuote("SPY", THU), price: 100, prevClose: 100 });

  it("moves the price, change and chart during the session", () => {
    let q = base();
    q = applyTrade(q, { symbol: "SPY", price: 101, time: ny(THU.date, "09:31") }, null, "alpaca");
    q = applyTrade(q, { symbol: "SPY", price: 102, time: ny(THU.date, "10:02") }, null, "alpaca");
    expect(q.price).toBe(102);
    expect(q.changePct).toBeCloseTo(0.02);
    expect(q.spark[0]).toBe(101);
    expect(q.spark[sparkIndex(ny(THU.date, "10:02"), THU)]).toBe(102);
    expect(q.spark).toHaveLength(78);
  });

  it("ignores late, out-of-order prints for the price", () => {
    let q = applyTrade(
      base(),
      { symbol: "SPY", price: 102, time: ny(THU.date, "10:00") },
      null,
      "alpaca",
    );
    q = applyTrade(q, { symbol: "SPY", price: 99, time: ny(THU.date, "09:59") }, null, "alpaca");
    expect(q.price).toBe(102);
  });

  it("rolls over to a new day on the first trade after the bell", () => {
    const wed = { ...emptyQuote("SPY", { ...THU, date: "2026-12-09" }), price: 100, prevClose: 98 };
    const q = applyTrade(
      wed,
      { symbol: "SPY", price: 103, time: ny(THU.date, "09:30") },
      null,
      "alpaca",
    );
    expect(q).toMatchObject({ day: THU.date, prevClose: 100, price: 103 });
    expect(q.changePct).toBeCloseTo(0.03);
  });

  it("keeps pre-market and after-hours prices apart from the day's price", () => {
    const wed = { ...emptyQuote("SPY", { ...THU, date: "2026-12-09" }), price: 100, prevClose: 98 };
    const pre = applyTrade(
      wed,
      { symbol: "SPY", price: 101, time: ny(THU.date, "08:00") },
      null,
      "alpaca",
    );
    expect(pre.price).toBe(100);
    expect(pre.ext).toMatchObject({ kind: "pre", price: 101 });
    expect(pre.ext!.changePct).toBeCloseTo(0.01);

    const after = applyTrade(
      base(),
      { symbol: "SPY", price: 99, time: ny(THU.date, "16:30") },
      null,
      "alpaca",
    );
    expect(after.ext).toMatchObject({ kind: "after", price: 99 });
    expect(after.price).toBe(100);
  });

  it("drops yesterday's after-hours price once pre-market starts", () => {
    const after = applyTrade(
      base(),
      { symbol: "SPY", price: 99, time: ny(THU.date, "16:30") },
      null,
      "alpaca",
    );
    expect(dropStaleExtended(after, marketStatus(ny(THU.date, "18:00"), null)).ext).not.toBeNull();
    expect(
      dropStaleExtended(after, marketStatus(ny("2026-12-11", "02:00"), null)).ext,
    ).not.toBeNull();
    expect(dropStaleExtended(after, marketStatus(ny("2026-12-11", "05:00"), null)).ext).toBeNull();
  });
});

describe("snapshots", () => {
  const snap = {
    latestTrade: { t: new Date(ny(THU.date, "10:15")).toISOString(), p: 505 },
    dailyBar: { t: "2026-12-10T05:00:00Z", c: 504 },
    prevDailyBar: { t: "2026-12-09T05:00:00Z", c: 500 },
  };

  it("builds today's quote while the market is open", () => {
    const q = quoteFromSnapshot("SPY", snap, marketStatus(ny(THU.date, "10:16"), null), null)!;
    expect(q).toMatchObject({ day: THU.date, price: 505, prevClose: 500 });
    expect(q.changePct).toBeCloseTo(0.01);
  });

  it("shows a flat day for a stock that hasn't traded yet this session", () => {
    const old = { ...snap, latestTrade: null, dailyBar: { t: "2026-12-09T05:00:00Z", c: 500 } };
    const q = quoteFromSnapshot("XYZ", old, marketStatus(ny(THU.date, "09:45"), null), null)!;
    expect(q).toMatchObject({ day: THU.date, price: 500, prevClose: 500, changePct: 0 });
  });

  it("before the bell shows yesterday's close and the pre-market price", () => {
    const early = {
      latestTrade: { t: new Date(ny(THU.date, "08:10")).toISOString(), p: 503 },
      dailyBar: { t: "2026-12-09T05:00:00Z", c: 500 },
      prevDailyBar: { t: "2026-12-08T05:00:00Z", c: 495 },
    };
    const q = quoteFromSnapshot("SPY", early, marketStatus(ny(THU.date, "08:15"), null), null)!;
    expect(q).toMatchObject({ day: "2026-12-09", price: 500, prevClose: 495 });
    expect(q.ext).toMatchObject({ kind: "pre", price: 503 });
  });

  it("fills the chart from bars and swaps in the official close", () => {
    const status = marketStatus(ny(THU.date, "17:00"), null);
    let q = quoteFromSnapshot("SPY", snap, status, null)!;
    q = withSparkBars(
      q,
      [
        { t: new Date(ny(THU.date, "09:30")).toISOString(), c: 501 },
        { t: new Date(ny(THU.date, "15:55")).toISOString(), c: 504 },
      ],
      null,
    );
    expect(q.spark[0]).toBe(501);
    expect(q.spark[sparkLength(THU) - 1]).toBe(504);
    q = withOfficialClose(q, { date: THU.date, close: 504.5, dayChange: 0.009 }, status);
    expect(q.price).toBe(504.5);
    expect(q.changePct).toBeCloseTo(0.009);
  });
});

describe("merging snapshot and stream", () => {
  it("keeps the newer price and both charts", () => {
    const a = { ...emptyQuote("SPY", THU), price: 101, prevClose: 100, time: 2 };
    a.spark[0] = 100.5;
    const b = { ...emptyQuote("SPY", THU), price: 100.8, prevClose: 100, time: 1 };
    b.spark[3] = 100.8;
    const m = mergeQuote(a, b);
    expect(m.price).toBe(101);
    expect(m.spark[0]).toBe(100.5);
    expect(m.spark[3]).toBe(100.8);
    expect(mergeQuote(b, a).price).toBe(101);
  });
});

describe("lastSettledDay", () => {
  const at = (iso: string) => lastSettledDay(Date.parse(iso), null);
  it("is the day before until 4:30 PM New York time, then today", () => {
    expect(at("2026-12-23T18:50:00Z")).toBe("2026-12-22");
    expect(at("2026-12-23T21:29:00Z")).toBe("2026-12-22");
    expect(at("2026-12-23T21:30:00Z")).toBe("2026-12-23");
  });
  it("skips weekends and holidays", () => {
    expect(at("2026-12-25T23:00:00Z")).toBe("2026-12-24"); // Christmas, a Friday
    expect(at("2026-12-28T15:00:00Z")).toBe("2026-12-24"); // Monday morning
  });
});
