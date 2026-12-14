import { describe, expect, it } from "vitest";
import { blendCloses, blendMany, goalHistory, rateNeeded, yearsAtRate } from "./goal";

const days = (n: number) => {
  const out: string[] = [];
  const d = new Date("2015-01-01T00:00:00Z");
  for (let i = 0; i < n; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
};

describe("yearsAtRate", () => {
  it("doubles in about 7 years at 10%", () => {
    const y = yearsAtRate({ start: 40_000, target: 80_000, monthly: 0 }, 0.1)!;
    expect(y).toBeGreaterThan(7);
    expect(y).toBeLessThan(7.4);
  });
  it("is faster with monthly adds and never at 0% without them", () => {
    expect(yearsAtRate({ start: 40_000, target: 80_000, monthly: 1000 }, 0)).toBeCloseTo(
      40 / 12,
      5,
    );
    expect(yearsAtRate({ start: 40_000, target: 80_000, monthly: 0 }, 0)).toBeNull();
  });
  it("rateNeeded inverts it", () => {
    const r = rateNeeded({ start: 40_000, target: 80_000, monthly: 0 }, 5)!;
    expect(r).toBeCloseTo(2 ** (1 / 5) - 1, 2);
  });
});

describe("goalHistory", () => {
  it("counts starts that reached the goal, only with a full window", () => {
    // Grows 10% a year, smoothly, for 12 years.
    const n = 252 * 12 + 1;
    const closes = Array.from({ length: n }, (_, i) => 100 * 1.1 ** (i / 252));
    const h = goalHistory(days(n), closes, { start: 40_000, target: 80_000, monthly: 0 })!;
    expect(h.byYear[6]!.share).toBe(0); // 7 years: not quite (needs 7.27)
    expect(h.byYear[7]!.share).toBe(1); // 8 years: every start
    expect(h.byYear[9]!.starts).toBeLessThan(h.byYear[0]!.starts);
    expect(h.typicalYears).toBe(8);
    expect(h.cagr).toBeCloseTo(0.1, 3);
    expect(h.worstDrop).toBe(0);
  });
  it("reports the worst fall and worst year", () => {
    const n = 252 * 3;
    const closes = Array.from({ length: n }, (_, i) => (i < 252 ? 100 : i < 400 ? 50 : 100));
    const h = goalHistory(days(n), closes, { start: 1, target: 3, monthly: 0 })!;
    expect(h.worstDrop).toBeCloseTo(-0.5);
    expect(h.worstYear).toBeCloseTo(-0.5);
    expect(h.typicalYears).toBeNull();
  });
});

describe("blendCloses", () => {
  it("mixes daily returns on shared dates", () => {
    const d = days(3);
    const out = blendCloses(
      { dates: d, closes: [100, 110, 110] },
      { dates: d, closes: [50, 50, 55] },
      0.6,
    );
    expect(out.closes[1]).toBeCloseTo(106);
    expect(out.closes[2]).toBeCloseTo(106 * 1.04);
  });
});

describe("blendMany", () => {
  const n = 600;
  const dates = days(n);
  const flat = { dates, closes: Array.from({ length: n }, () => 50) };
  const up = { dates, closes: Array.from({ length: n }, (_, i) => 10 * 1.001 ** i) };

  it("is the one part when there is only one", () => {
    const b = blendMany([{ ...up, weight: 1 }]);
    expect(b.closes[0]).toBe(100);
    expect(b.closes.at(-1)).toBeCloseTo((100 * up.closes.at(-1)!) / up.closes[0]!, 6);
  });

  it("matches blendCloses when set back to its split daily", () => {
    const a = blendMany([
      { ...up, weight: 70 },
      { ...flat, weight: 30 },
    ]);
    const b = blendCloses(up, flat, 0.7);
    expect(a.closes.at(-1)).toBeCloseTo(b.closes.at(-1)!, 6);
  });

  it("lets parts drift between yearly resets", () => {
    const yearly = blendMany(
      [
        { ...up, weight: 50 },
        { ...flat, weight: 50 },
      ],
      { rebalanceEvery: 252 },
    );
    // Day 10: no reset yet, so it's simply half in each from day 0.
    const expected = 50 + 50 * (up.closes[10]! / up.closes[0]!);
    expect(yearly.closes[10]).toBeCloseTo(expected, 6);
  });

  it("only keeps days every part has", () => {
    const late = { dates: dates.slice(100), closes: up.closes.slice(100) };
    const b = blendMany([
      { ...flat, weight: 1 },
      { ...late, weight: 1 },
    ]);
    expect(b.dates[0]).toBe(dates[100]);
    expect(b.dates.length).toBe(n - 100);
  });
});
