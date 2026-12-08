import { describe, expect, it } from "vitest";
import {
  findDate,
  impliedYearlyChange,
  parseVestingSchedule,
  projectVests,
  scheduleText,
  summarizeGrant,
} from "./rsu";

describe("findDate", () => {
  it("reads common formats", () => {
    expect(findDate("15-May-2027 4000")?.date).toBe("2027-05-15");
    expect(findDate("15 May 2027")?.date).toBe("2027-05-15");
    expect(findDate("May 15, 2027")?.date).toBe("2027-05-15");
    expect(findDate("2027-05-15")?.date).toBe("2027-05-15");
    expect(findDate("5/15/2027")?.date).toBe("2027-05-15");
    expect(findDate("31-Feb-2027")).toBeNull();
  });
});

const PASTED = `15-May-2027 4000
15-Aug-2027 1000
15-Nov-2027 1000
15-Feb-2028 1000
15-May-2028 1000
15-Aug-2028 1000
15-Nov-2028 1000
15-Feb-2029 1000
15-May-2029 1000
15-Aug-2029 1000
15-Nov-2028 1000
15-Feb-2029 1000
15-May-2029 1000`;

describe("parseVestingSchedule", () => {
  it("reads a schedule and flags repeated and out-of-order dates", () => {
    const p = parseVestingSchedule(PASTED);
    expect(p.problems).toEqual([]);
    expect(p.rows).toHaveLength(13);
    expect(p.warnings.some((w) => w.includes("2028-11-15"))).toBe(true);
    expect(p.warnings.some((w) => w.includes("comes earlier"))).toBe(true);
    expect(p.vests).toHaveLength(10);
  });

  it("reads the corrected schedule cleanly", () => {
    const fixed = PASTED.replace(
      /15-Nov-2028 1000\n15-Feb-2029 1000\n15-May-2029 1000$/,
      "15-Nov-2029 1000\n15-Feb-2030 1000\n15-May-2030 1000",
    );
    const p = parseVestingSchedule(`Vest date\tShares\n${fixed}`);
    expect(p.problems).toEqual([]);
    expect(p.warnings).toEqual([]);
    expect(p.vests.reduce((s, v) => s + v.shares, 0)).toBe(16000);
    expect(p.vests.at(-1)).toEqual({ date: "2030-05-15", shares: 1000 });
    expect(parseVestingSchedule(scheduleText(p.vests)).vests).toEqual(p.vests);
  });

  it("explains lines it can't read", () => {
    const p = parseVestingSchedule("15-May-2027\nsoon 50\n2027-08-15 1,000");
    expect(p.problems).toHaveLength(2);
    expect(p.vests).toEqual([{ date: "2027-08-15", shares: 1000 }]);
  });
});

describe("summarizeGrant", () => {
  const grant = {
    vests: [
      { date: "2027-05-15", shares: 4000 },
      { date: "2027-08-15", shares: 1000 },
      { date: "2028-11-15", shares: 1000 },
    ],
    manualPrice: 100,
    manualPriceDate: "2026-12-01",
  };
  it("splits vested and unvested and values the rest", () => {
    const s = summarizeGrant(grant, "2027-05-15", null);
    expect(s.vested).toBe(4000);
    expect(s.unvested).toBe(2000);
    expect(s.next?.date).toBe("2027-08-15");
    expect(s.daysToNext).toBe(92);
    expect(s.priceFrom).toBe("manual");
    expect(s.unvestedValue).toBe(200000);
    expect(s.nextYearShares).toBe(1000);
    expect(s.schedule.map((r) => r.status)).toEqual(["vested", "next", "later"]);
  });
  it("prefers a market price over a typed one", () => {
    const s = summarizeGrant(grant, "2026-12-08", { close: 200, date: "2026-12-07" });
    expect(s.priceFrom).toBe("market");
    expect(s.unvestedValue).toBe(6000 * 200);
    expect(s.vested).toBe(0);
  });
});

describe("projectVests", () => {
  const vests = [
    { date: "2026-01-01", shares: 50 },
    { date: "2027-12-08", shares: 100 },
    { date: "2028-12-07", shares: 100 },
  ];
  it("leaves out vested batches and compounds the yearly change", () => {
    const p = projectVests(vests, "2026-12-08", 100, 0.1, 0.4);
    expect(p.rows).toHaveLength(2);
    expect(p.rows[0]!.price).toBeCloseTo(110, 0);
    expect(p.rows[1]!.price).toBeCloseTo(121, 0);
    expect(p.flatValue).toBe(20000);
    expect(p.totalValue).toBeCloseTo(23100, -2);
    expect(p.afterTax).toBeCloseTo(p.totalValue * 0.6, 6);
    expect(p.rows[1]!.runningValue).toBeCloseTo(p.totalValue, 6);
  });
  it("flat means today's price", () => {
    const p = projectVests(vests, "2026-12-08", 100, 0);
    expect(p.totalValue).toBeCloseTo(p.flatValue, 6);
  });
});

describe("impliedYearlyChange", () => {
  it("finds the yearly change that reaches a target", () => {
    const g = impliedYearlyChange(100, 121, "2026-12-08", "2028-12-07")!;
    expect(g).toBeCloseTo(0.1, 2);
    expect(impliedYearlyChange(100, 121, "2026-12-08", "2026-01-01")).toBeNull();
  });
});
