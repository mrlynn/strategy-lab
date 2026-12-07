import { describe, expect, it } from "vitest";
import {
  backToLevel,
  betaLast,
  changeBetween,
  dropEpisodes,
  fillForward,
  gainToRecover,
  indexOnOrAfter,
  indexOnOrBefore,
  lumpSum,
  monthlyInvesting,
  worstDropBetween,
} from "./whatif";

const dates = ["2020-01-02", "2020-01-03", "2020-02-03", "2020-02-04", "2020-03-02", "2021-03-02"];

describe("what-if helpers", () => {
  it("finds dates on or after / on or before", () => {
    expect(indexOnOrAfter(dates, "2020-01-03")).toBe(1);
    expect(indexOnOrAfter(dates, "2020-01-04")).toBe(2);
    expect(indexOnOrAfter(dates, "2030-01-01")).toBe(-1);
    expect(indexOnOrBefore(dates, "2020-01-04")).toBe(1);
    expect(indexOnOrBefore(dates, "2019-01-01")).toBe(-1);
    expect(indexOnOrBefore(dates, "2030-01-01")).toBe(5);
  });

  it("fills gaps forward but leaves leading gaps", () => {
    expect(fillForward([null, 2, null, 3])).toEqual([null, 2, 2, 3]);
  });

  it("values a lump sum and finds the worst point", () => {
    const closes = [100, 110, 55, 60, 120, 150];
    const r = lumpSum(dates, closes, 0, 5, 1000)!;
    expect(r.final).toBeCloseTo(1500);
    expect(r.gain).toBeCloseTo(500);
    expect(r.lowestValue).toBeCloseTo(550);
    expect(r.lowestDate).toBe("2020-02-03");
    expect(r.worstDrop).toBeCloseTo(-0.5);
    expect(r.worstDropFrom).toBe("2020-01-03");
    expect(r.cagr).not.toBeNull();
    // Less than a year: no per-year figure.
    expect(lumpSum(dates, closes, 0, 4, 1000)!.cagr).toBeNull();
  });

  it("starts a lump sum on the first day with a price", () => {
    const r = lumpSum(dates, [null, null, 50, 100, 100, 100], 0, 5, 100)!;
    expect(r.startDate).toBe("2020-02-03");
    expect(r.final).toBeCloseTo(200);
  });

  it("buys once a month", () => {
    const closes = [100, 200, 50, 50, 100, 100];
    const r = monthlyInvesting(dates, closes, 0, 5, 100)!;
    // Jan (100), Feb (50), Mar 2020 (100), Mar 2021 (100): one buy per calendar month seen.
    expect(r.buys).toBe(4);
    expect(r.totalIn).toBe(400);
    // units: 1 + 2 + 1 + 1 = 5, at 100 = 500
    expect(r.final).toBeCloseTo(500);
    expect(r.gainPct).toBeCloseTo(0.25);
  });

  it("finds drops, their troughs and recoveries", () => {
    const d = ["a", "b", "c", "d", "e", "f", "g", "h"].map((x, i) => `2020-01-0${i + 1}`);
    const c = [100, 80, 70, 100, 105, 90, 80, 84];
    const eps = dropEpisodes(d, c, 0.2);
    expect(eps).toHaveLength(2);
    expect(eps[0]!.drop).toBeCloseTo(-0.3);
    expect(eps[0]!.troughDate).toBe("2020-01-03");
    expect(eps[0]!.recoveredDate).toBe("2020-01-04");
    expect(eps[1]!.peakDate).toBe("2020-01-05");
    expect(eps[1]!.recoveredDate).toBeNull();
    expect(dropEpisodes(d, c, 0.35)).toHaveLength(0);
  });

  it("measures periods", () => {
    const c = [100, 120, 90, 95, 130, 99];
    expect(changeBetween(c, 0, 4)).toBeCloseTo(0.3);
    expect(worstDropBetween(c, 0, 3)).toBeCloseTo(-0.25);
    expect(backToLevel(dates, c, 1, 2)).toBe("2020-03-02");
    expect(gainToRecover(-0.5)).toBeCloseTo(1);
  });

  it("computes beta as the slope against the market", () => {
    const m: number[] = [100];
    const s: number[] = [100];
    for (let i = 1; i < 300; i++) {
      const r = (i % 2 ? 0.01 : -0.008) * (1 + (i % 5) / 10);
      m.push(m[i - 1]! * (1 + r));
      s.push(s[i - 1]! * (1 + 1.5 * r));
    }
    expect(betaLast(s, m)).toBeCloseTo(1.5, 5);
  });
});
