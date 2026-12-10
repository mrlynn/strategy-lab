import { describe, expect, it } from "vitest";
import { nyTimeToMs } from "./live-quotes";
import {
  earningsSentence,
  exchangeOpen,
  gapPreview,
  gapSize,
  hoursInNewYork,
  overnightEarnings,
  overnightMovers,
  overnightQuote,
  overnightStory,
  overnightWindow,
  surprise,
  WORLD_MARKETS,
  type OvernightQuote,
} from "./overnight";

const at = (date: string, hhmm: string) => nyTimeToMs(date, hhmm);

describe("overnightWindow", () => {
  it("after the close measures from today's close and heads into tomorrow", () => {
    const w = overnightWindow(at("2026-12-09", "17:00"));
    expect(w.stage).toBe("after-hours");
    expect(w.refDay.date).toBe("2026-12-09");
    expect(w.nextDay.date).toBe("2026-12-10");
    expect(w.refCloseAt).toBe(at("2026-12-09", "16:00"));
    expect(w.nextOpenAt).toBe(at("2026-12-10", "09:30"));
  });

  it("late at night and before 4 AM is 'overnight'", () => {
    expect(overnightWindow(at("2026-12-09", "22:00")).stage).toBe("overnight");
    const early = overnightWindow(at("2026-12-10", "02:00"));
    expect(early.stage).toBe("overnight");
    expect(early.refDay.date).toBe("2026-12-09");
    expect(early.nextDay.date).toBe("2026-12-10");
  });

  it("pre-market heads into today", () => {
    const w = overnightWindow(at("2026-12-10", "08:00"));
    expect(w.stage).toBe("pre-market");
    expect(w.refDay.date).toBe("2026-12-09");
    expect(w.preStartAt).toBe(at("2026-12-10", "04:00"));
  });

  it("while open, looks back at last night", () => {
    const w = overnightWindow(at("2026-12-10", "11:00"));
    expect(w.stage).toBe("open");
    expect(w.refDay.date).toBe("2026-12-09");
    expect(w.nextDay.date).toBe("2026-12-10");
  });

  it("over a weekend runs from Friday's close to Monday's open", () => {
    const w = overnightWindow(at("2026-12-12", "12:00"));
    expect(w.stage).toBe("overnight");
    expect(w.refDay.date).toBe("2026-12-11");
    expect(w.nextDay.date).toBe("2026-12-14");
  });

  it("skips Christmas and uses the half day's 1 PM close", () => {
    const w = overnightWindow(at("2026-12-24", "15:00"));
    expect(w.stage).toBe("after-hours");
    expect(w.refCloseAt).toBe(at("2026-12-24", "13:00"));
    expect(w.nextDay.date).toBe("2026-12-28");
  });
});

describe("overnightQuote", () => {
  const w = overnightWindow(at("2026-12-10", "08:30"));
  const bars = [
    { t: at("2026-12-09", "15:30"), c: 99, v: 1e6 }, // regular session: ignored
    { t: at("2026-12-09", "16:00"), c: 104, v: 40_000 },
    { t: at("2026-12-09", "19:30"), c: 105, v: 2_000 },
    { t: at("2026-12-10", "04:00"), c: 106, v: 1_000 },
    { t: at("2026-12-10", "07:30"), c: 107, v: 9_000 },
  ];

  it("splits after-hours from pre-market and measures from the close", () => {
    const q = overnightQuote({ symbol: "X", refClose: 100, bars }, w)!;
    expect(q.afterPrice).toBe(105);
    expect(q.afterChange).toBeCloseTo(0.05);
    expect(q.afterVolume).toBe(42_000);
    expect(q.prePrice).toBe(107);
    expect(q.preVolume).toBe(10_000);
    expect(q.price).toBe(107);
    expect(q.change).toBeCloseTo(0.07);
    expect(q.source).toBe("delayed");
    expect(q.thin).toBe(false);
    expect(q.points).toEqual([100, 104, 105, 106, 107]);
  });

  it("uses a newer live trade, but not an old one", () => {
    const newer = overnightQuote(
      { symbol: "X", refClose: 100, bars, live: { price: 108, t: at("2026-12-10", "08:25") } },
      w,
    )!;
    expect(newer.price).toBe(108);
    expect(newer.source).toBe("live");
    const older = overnightQuote(
      { symbol: "X", refClose: 100, bars, live: { price: 90, t: at("2026-12-10", "06:00") } },
      w,
    )!;
    expect(older.price).toBe(107);
  });

  it("marks thin trading and handles no trades at all", () => {
    const thin = overnightQuote(
      { symbol: "X", refClose: 100, bars: [{ t: at("2026-12-10", "05:00"), c: 108, v: 300 }] },
      w,
    )!;
    expect(thin.thin).toBe(true);
    const none = overnightQuote({ symbol: "X", refClose: 100, bars: [] }, w)!;
    expect(none.price).toBeNull();
    expect(none.change).toBeNull();
    expect(overnightQuote({ symbol: "X", refClose: null, bars }, w)).toBeNull();
  });

  it("once open, the official open is the price", () => {
    const open = overnightWindow(at("2026-12-10", "10:30"));
    const q = overnightQuote({ symbol: "X", refClose: 100, bars, open: 103 }, open)!;
    expect(q.price).toBe(103);
    expect(q.source).toBe("open");
    expect(q.thin).toBe(false);
  });
});

function q(symbol: string, change: number | null, thin = false): OvernightQuote {
  return {
    symbol,
    refClose: 100,
    afterPrice: null,
    afterChange: null,
    afterVolume: 0,
    prePrice: null,
    prePriceChange: null,
    preVolume: 0,
    price: change == null ? null : 100 * (1 + change),
    change,
    priceAt: null,
    source: "delayed",
    volume: thin ? 10 : 50_000,
    thin,
    points: [],
  };
}

describe("overnightMovers", () => {
  it("ranks the biggest moves, skipping thin and tiny ones", () => {
    const m = overnightMovers([
      q("A", 0.08),
      q("B", 0.02),
      q("C", 0.15, true),
      q("D", -0.05),
      q("E", 0.004),
      q("F", null),
    ]);
    expect(m.up.map((x) => x.symbol)).toEqual(["A", "B"]);
    expect(m.down.map((x) => x.symbol)).toEqual(["D"]);
  });
});

describe("earnings", () => {
  it("judges beats and misses with a small 'as expected' band", () => {
    expect(surprise(1.1, 1.0).verdict).toBe("beat");
    expect(surprise(0.9, 1.0).verdict).toBe("miss");
    expect(surprise(1.01, 1.0).verdict).toBe("inline");
    expect(surprise(0.03, 0.02).verdict).toBe("beat");
    expect(surprise(0.024, 0.02).verdict).toBe("inline");
    expect(surprise(null, 1).verdict).toBe("pending");
    expect(surprise(1, null).verdict).toBe("unknown");
    expect(surprise(-0.5, -0.6).verdict).toBe("beat");
  });

  it("keeps only reports from while the market was shut", () => {
    const w = overnightWindow(at("2026-12-10", "08:00"));
    const all = [
      { symbol: "A", date: "2026-12-09", hour: "amc" },
      { symbol: "B", date: "2026-12-09", hour: "bmo" },
      { symbol: "C", date: "2026-12-10", hour: "bmo" },
      { symbol: "D", date: "2026-12-10", hour: "amc" },
    ];
    expect(overnightEarnings(all, w).map((e) => e.symbol)).toEqual(["A", "C"]);
  });

  it("says it in a sentence", () => {
    const e = {
      symbol: "ORCL",
      date: "2026-12-09",
      hour: "amc",
      epsActual: 1.6,
      epsEstimate: 1.47,
      revenueActual: 15.9e9,
      revenueEstimate: 16.2e9,
    };
    expect(earningsSentence(e, -0.062)).toBe(
      "ORCL beat the profit forecast and missed on sales, and the stock is down 6.2% since the close.",
    );
    expect(earningsSentence({ ...e, epsActual: null }, null)).toContain("aren't out yet");
  });
});

describe("world markets", () => {
  const tokyo = WORLD_MARKETS.find((m) => m.symbol === "EWJ")!;
  const london = WORLD_MARKETS.find((m) => m.symbol === "EWU")!;
  it("knows when Tokyo and London are trading", () => {
    // 9 PM New York on Wed 9 Dec = 11 AM Thu in Tokyo.
    expect(exchangeOpen(tokyo, at("2026-12-09", "21:00"))).toBe(true);
    expect(exchangeOpen(london, at("2026-12-09", "21:00"))).toBe(false);
    // 5 AM New York = 10 AM London.
    expect(exchangeOpen(london, at("2026-12-10", "05:00"))).toBe(true);
    expect(exchangeOpen(tokyo, at("2026-12-10", "05:00"))).toBe(false);
  });
  it("shows hours in New York time", () => {
    expect(hoursInNewYork(tokyo, "2026-12-10")).toBe("7 PM – 1:30 AM");
    expect(hoursInNewYork(london, "2026-12-10")).toBe("3 AM – 11:30 AM");
  });
});

describe("gap preview", () => {
  it("sorts by size of move and works out the dollar effect", () => {
    const quotes = new Map([
      ["AAPL", q("AAPL", -0.01)],
      ["NVDA", q("NVDA", 0.05)],
    ]);
    const rows = gapPreview(quotes, [
      { symbol: "AAPL", shares: 10, tags: ["Own it"] },
      { symbol: "NVDA", shares: 0, tags: ["My stocks"] },
      { symbol: "ZZZ", shares: 1, tags: [] },
    ]);
    expect(rows.map((r) => r.symbol)).toEqual(["NVDA", "AAPL"]);
    expect(rows[1]!.dollarChange).toBe(-10);
    expect(rows[0]!.dollarChange).toBeNull();
    expect(gapSize(0.05)).toBe("big");
    expect(gapSize(-0.012)).toBe("notable");
    expect(gapSize(0.002)).toBe("small");
  });
});

describe("overnightStory", () => {
  it("tells the night in plain sentences", () => {
    const lines = overnightStory({
      stage: "pre-market",
      spy: q("SPY", 0.0042),
      world: [
        { region: "Asia", change: 0.01 },
        { region: "Asia", change: 0.004 },
        { region: "Europe", change: -0.003 },
        { region: "Europe", change: 0.005 },
      ],
      crypto: [{ name: "Bitcoin", change: -0.021 }],
      earnings: [
        { symbol: "ORCL", change: -0.062 },
        { symbol: "ADBE", change: 0.03 },
      ],
      mineBig: [{ symbol: "NVDA", change: 0.05 }],
    });
    expect(lines[0]).toBe(
      "Before the bell, the S&P 500 fund (SPY) is up 0.4%, so stocks look set to open a little higher.",
    );
    expect(lines[1]).toBe("Asia's markets were all up (average up 0.7%).");
    expect(lines[2]).toBe("Europe's markets were mixed (average up 0.1%).");
    expect(lines[3]).toBe("Bitcoin is down 2.1% since the US close.");
    expect(lines[4]).toContain("ORCL moved most (down 6.2%)");
    expect(lines[5]).toContain("NVDA (up 5.0%)");
  });
});
