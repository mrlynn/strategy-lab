import { describe, expect, it } from "vitest";
import {
  ECON_CALENDAR,
  MARKET_HUB_FUNDS,
  PULSE,
  SECTORS,
  buildTile,
  glossaryEntry,
  heatStrength,
  lessonKeys,
  parseFredCsv,
  pickLesson,
  sectorStory,
  splitMovers,
  upcomingCalendar,
  vixMood,
  type PulseDef,
  type SectorTile,
  type SeriesPoint,
} from "./index";

const def = (k: string) => PULSE.find((p) => p.key === k) as PulseDef;
const series = (start: string, values: number[]): SeriesPoint[] =>
  values.map((value, i) => {
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d.toISOString().slice(0, 10), value };
  });

describe("parseFredCsv", () => {
  it("reads the new and old headers and skips missing days", () => {
    const csv =
      "observation_date,DGS10\n2026-12-03,4.10\n2026-12-04,.\n2026-12-07,\n2026-12-08,4.18\n";
    expect(parseFredCsv(csv)).toEqual([
      { date: "2026-12-03", value: 4.1 },
      { date: "2026-12-08", value: 4.18 },
    ]);
    expect(parseFredCsv("DATE,SP500\r\n2026-12-08,6800.5\r\n")).toEqual([
      { date: "2026-12-08", value: 6800.5 },
    ]);
    expect(parseFredCsv("<html>nope</html>")).toEqual([]);
  });
});

describe("buildTile", () => {
  it("uses FRED when it's as new as the fund", () => {
    const t = buildTile(def("sp500"), {
      fred: series("2026-12-01", [6700, 6800]),
      fund: series("2026-12-01", [670, 680]),
    });
    expect(t.value).toBe(6800);
    expect(t.standIn).toBe(false);
    expect(t.source).toMatch(/FRED/);
    expect(t.change).toBeCloseTo(6800 / 6700 - 1);
  });

  it("lets the fund stand in when FRED is a day behind, and says why", () => {
    const t = buildTile(def("sp500"), {
      fred: series("2026-12-01", [6700, 6800]),
      fund: series("2026-12-01", [670, 680, 690]),
    });
    expect(t.value).toBe(690);
    expect(t.unit).toBe("usd");
    expect(t.standIn).toBe(true);
    expect(t.asOf).toBe("2026-12-03");
    expect(t.source).toMatch(/SPY.*isn't out yet/);
  });

  it("gives yields in percentage points, not percent of percent", () => {
    const t = buildTile(def("tenYear"), { fred: series("2026-12-01", [4.1, 4.18]) });
    expect(t.change).toBeNull();
    expect(t.changePts).toBeCloseTo(0.08);
    expect(t.value).toBe(4.18);
  });

  it("marks gold (fund only) as a stand-in and labels the VIX mood", () => {
    expect(buildTile(def("gold"), { fund: series("2026-12-01", [200, 202]) }).standIn).toBe(true);
    const v = buildTile(def("vix"), { fred: series("2026-12-01", [14, 22]) });
    expect(v.mood).toBe("nervous");
    expect(vixMood(12)).toBe("calm");
    expect(vixMood(35)).toBe("fearful");
  });

  it("measures the month from 21 trading days back and keeps a month for the sparkline", () => {
    const vals = Array.from({ length: 40 }, (_, i) => 100 + i);
    const t = buildTile(def("smallCaps"), { fund: series("2026-10-01", vals) });
    expect(t.monthChange).toBeCloseTo(139 / 118 - 1);
    expect(t.spark).toHaveLength(22);
  });

  it("is empty but safe with no data", () => {
    const t = buildTile(def("bitcoin"), {});
    expect(t.value).toBeNull();
    expect(t.spark).toEqual([]);
  });
});

const sector = (symbol: string, d: number | null, m: number | null = null): SectorTile => {
  const s = SECTORS.find((x) => x.symbol === symbol)!;
  return { ...s, day: d, month: m, asOf: "2026-12-08" };
};

describe("sectors", () => {
  it("tells a cautious day from a confident one", () => {
    const cautious = sectorStory([
      sector("XLU", 0.012),
      sector("XLK", -0.015),
      sector("XLF", 0.002),
    ]);
    expect(cautious).toMatch(/^2 of 3 sectors rose\. Utilities did best \(\+1\.2%\)/);
    expect(cautious).toMatch(/cautious/);
    expect(sectorStory([sector("XLK", 0.02), sector("XLP", -0.01)])).toMatch(/confident/);
    expect(sectorStory([sector("XLK", null)])).toBeNull();
  });

  it("saturates colour at 2% a day and 8% a month", () => {
    expect(heatStrength(0.01, "day")).toBeCloseTo(0.5);
    expect(heatStrength(-0.05, "day")).toBe(1);
    expect(heatStrength(0.04, "month")).toBeCloseTo(0.5);
    expect(heatStrength(null, "day")).toBe(0);
  });

  it("needs bars for every sector and pulse fund", () => {
    expect(SECTORS).toHaveLength(11);
    for (const s of ["XLC", "XLRE", "GLD", "USO", "UUP", "IEF", "IWM"])
      expect(MARKET_HUB_FUNDS).toContain(s);
  });
});

describe("calendar", () => {
  it("is sorted, official-looking and covers the Fed meeting on Dec 9, 2026", () => {
    const dates = ECON_CALENDAR.map((e) => e.date);
    expect([...dates].sort()).toEqual(dates);
    expect(ECON_CALENDAR.find((e) => e.date === "2026-12-09")?.kind).toBe("fed");
    expect(ECON_CALENDAR.filter((e) => e.kind === "fed" && e.date.startsWith("2027"))).toHaveLength(
      8,
    );
  });

  it("merges earnings with economic dates for the next two weeks, morning first", () => {
    const { items, econRunsOut } = upcomingCalendar("2026-12-09", [
      { symbol: "ORCL", date: "2026-12-10", hour: "amc" },
      { symbol: "OLD", date: "2026-12-01", hour: "bmo" },
      { symbol: "FAR", date: "2027-02-01", hour: "bmo" },
    ]);
    expect(items.map((i) => (i.type === "econ" ? i.kind : i.symbol))).toEqual([
      "fed",
      "cpi",
      "ORCL",
    ]);
    expect(econRunsOut).toBe(false);
    expect(upcomingCalendar("2027-12-25", []).econRunsOut).toBe(true);
  });
});

describe("movers", () => {
  it("splits gainers and losers, biggest first", () => {
    const m = (symbol: string, dayChange: number) => ({
      symbol,
      dayChange,
      close: 10,
      date: "2026-12-08",
      tags: [],
    });
    const { up, down } = splitMovers([m("A", 0.01), m("B", 0.05), m("C", -0.02), m("D", -0.08)], 1);
    expect(up.map((x) => x.symbol)).toEqual(["B"]);
    expect(down.map((x) => x.symbol)).toEqual(["D"]);
  });
});

describe("pickLesson", () => {
  const quiet = { tiles: [], sectors: [], calendar: [] };

  it("explains the Fed on Fed day", () => {
    const { items } = upcomingCalendar("2026-12-09", []);
    const l = pickLesson({ ...quiet, today: "2026-12-09", calendar: items });
    expect(l.glossary).toBe("fomc");
    expect(l.today).toMatch(/today at 2:00 PM/);
  });

  it("picks a big yield move over a quiet market", () => {
    const tiles = [
      buildTile(def("tenYear"), { fred: series("2026-12-01", [4.0, 4.15]) }),
      buildTile(def("sp500"), { fred: series("2026-12-01", [100, 100.2]) }),
    ];
    const l = pickLesson({ ...quiet, today: "2026-12-14", tiles });
    expect(l.glossary).toBe("tenYearYield");
    expect(l.today).toMatch(/rose 0\.15 percentage points to 4\.15%/);
  });

  it("rotates on a quiet day, and every lesson has a glossary entry", () => {
    const a = pickLesson({ ...quiet, today: "2026-12-14" });
    const b = pickLesson({ ...quiet, today: "2026-12-15" });
    expect(a.glossary).not.toBe(b.glossary);
    for (const k of lessonKeys()) expect(glossaryEntry(k), k).toBeDefined();
    for (const p of PULSE) expect(glossaryEntry(p.glossary), p.glossary).toBeDefined();
  });
});
