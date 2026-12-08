import { describe, expect, it } from "vitest";
import { adjustBars } from "./adjust";
import { buyCheck, outcome, quantile } from "./buy-check";
import type { RawBar } from "./types";

/** Weekday bars from 2016-01-04 following `price(i)`. */
function series(symbol: string, n: number, price: (i: number) => number) {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2016, 0, 4));
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) {
      const p = price(out.length);
      out.push({ date: d.toISOString().slice(0, 10), o: p, h: p, l: p, c: p, v: 1000 });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return adjustBars(symbol, out, []);
}

describe("quantile and outcome", () => {
  it("interpolates percentiles", () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([0, 10], 0.1)).toBeCloseTo(1);
    expect(quantile([], 0.5)).toBeNull();
  });
  it("summarises returns, ignoring nulls", () => {
    const o = outcome([0.1, -0.2, null, 0.3]);
    expect(o.count).toBe(3);
    expect(o.median).toBeCloseTo(0.1);
    expect(o.upShare).toBeCloseTo(2 / 3);
    expect(o.worst).toBeCloseTo(-0.2);
    expect(o.best).toBeCloseTo(0.3);
  });
});

describe("buyCheck", () => {
  it("describes a steady climb at its high", () => {
    const s = series("UP", 900, (i) => 100 * 1.0005 ** i);
    const spy = series("SPY", 900, (i) => 100 * 1.0003 ** i);
    const b = buyCheck(s, spy)!;
    expect(b.situation.fromHigh1y).toBeCloseTo(0, 8);
    expect(b.situation.rangePos1y).toBeCloseTo(1, 8);
    expect(b.situation.vs200).toBeGreaterThan(0);
    expect(b.situation.change.y1).toBeCloseTo(1.0005 ** 252 - 1, 6);
    // Every one-year hold beat the slower fund.
    expect(b.versus!.beatShare).toBe(1);
    expect(b.versus!.stockMaxDrop).toBe(0);
    // All similar days went up afterwards, and none dipped.
    expect(b.similar!.after.y1.upShare).toBe(1);
    expect(b.similar!.dipY1.worst).toBe(0);
  });

  it("finds earlier days that looked like today, at least a month apart", () => {
    // A wave: up and down every ~200 days, ending part-way down a slide.
    const wave = (i: number) => 100 + 20 * Math.sin(i / 32);
    const s = series("WAVE", 1500, wave);
    const b = buyCheck(s)!;
    const days = b.similar!.days;
    expect(days.length).toBeGreaterThan(5);
    const idx = days.map((d) => s.dates.indexOf(d.date)).sort((a, z) => a - z);
    for (let k = 1; k < idx.length; k++) expect(idx[k]! - idx[k - 1]!).toBeGreaterThanOrEqual(21);
    // The closest matches sit at the same point in the wave (phase within ~0.4 rad).
    const phase = (i: number) => (((i / 32) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const now = phase(s.dates.length - 1);
    const best = s.dates.indexOf(days[0]!.date);
    const diff = Math.abs(phase(best) - now);
    expect(Math.min(diff, 2 * Math.PI - diff)).toBeLessThan(0.4);
    // No look-ahead: no matched day lacks the next three months.
    for (const d of days) expect(d.m3).not.toBeNull();
    // No S&P 500 given: nothing to compare with.
    expect(b.versus).toBeNull();
    expect(b.similar!.beatSpyShare).toBeNull();
  });

  it("skips the similar-days look with too little history", () => {
    const s = series("NEW", 150, (i) => 50 + i * 0.1);
    const b = buyCheck(s)!;
    expect(b.similar).toBeNull();
    expect(b.situation.fromHigh1y).toBeNull();
    expect(b.situation.vs200).toBeNull();
    expect(b.situation.change.m1).not.toBeNull();
  });
});
