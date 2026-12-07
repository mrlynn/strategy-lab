import {
  SCREEN_PRESETS,
  calmLabel,
  screenPreset,
  sortStats,
  trendLabel,
} from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { adjustBars } from "./adjust";
import { computeStockStats, maxDrawdown, steadiness } from "./stock-stats";
import type { RawBar } from "./types";

/** Weekday bars from 2020-01-01 following `price(i)`. */
function series(symbol: string, n: number, price: (i: number) => number, volume = 1000) {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2020, 0, 1));
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) {
      const p = price(out.length);
      out.push({ date: d.toISOString().slice(0, 10), o: p, h: p, l: p, c: p, v: volume });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return adjustBars(symbol, out, []);
}

describe("computeStockStats", () => {
  it("measures a steady climb", () => {
    // +0.1% every day for 400 days.
    const s = computeStockStats(series("UP", 400, (i) => 100 * 1.001 ** i))!;
    expect(s.change.y1).toBeCloseTo(1.001 ** 252 - 1, 4);
    expect(s.change.m1).toBeCloseTo(1.001 ** 21 - 1, 4);
    expect(s.change.y5).toBeNull();
    expect(s.fromHigh52).toBe(0);
    expect(s.above200).toBe(true);
    expect(s.sma50Above200).toBe(true);
    expect(s.sma200Rising).toBe(true);
    expect(s.steadiness1y).toBeGreaterThan(0.999);
    expect(s.volatility1y).toBeCloseTo(0, 6);
    expect(s.maxDrawdownAll).toBe(0);
    expect(trendLabel(s)).toBe("up");
    // Average of close × volume over the last 63 days.
    let sum = 0;
    for (let i = 337; i < 400; i++) sum += 100 * 1.001 ** i * 1000;
    expect(s.dollarVolume3m).toBeCloseTo(sum / 63, -1);
  });

  it("finds the 1-year high and how far below it the price is", () => {
    // Up to 200 by day 300, then down 1% a day.
    const s = computeStockStats(
      series("DROP", 360, (i) => (i <= 300 ? 100 + i / 3 : 200 * 0.99 ** (i - 300))),
    )!;
    expect(s.high52).toBe(200);
    expect(s.fromHigh52).toBeCloseTo(0.99 ** 59 - 1, 4);
    expect(s.maxDrawdown1y).toBeCloseTo(0.99 ** 59 - 1, 4);
    expect(s.above200).toBe(false);
  });

  it("compares with SPY over the same dates and measures beta", () => {
    const spy = series("SPY", 300, (i) => 100 * (1 + 0.01 * Math.sin(i / 3)));
    // Moves exactly twice as much as SPY each day.
    const closes: number[] = [100];
    for (let i = 1; i < 300; i++) {
      const r = spy.adj.c[i]! / spy.adj.c[i - 1]! - 1;
      closes.push(closes[i - 1]! * (1 + 2 * r));
    }
    const s = computeStockStats(
      series("TWICE", 300, (i) => closes[i]!),
      spy,
    )!;
    expect(s.beta1y).toBeCloseTo(2, 2);
    const spy1y = spy.adj.c[299]! / spy.adj.c[299 - 252]! - 1;
    expect(s.spy1y).toBeCloseTo(spy1y, 4);
    expect(s.vsSpy1y).toBeCloseTo(s.change.y1! - spy1y, 4);
  });

  it("leaves year-long numbers empty for a young stock", () => {
    const s = computeStockStats(series("NEW", 120, (i) => 10 + i))!;
    expect(s.change.y1).toBeNull();
    expect(s.volatility1y).toBeNull();
    expect(s.sma200).toBeNull();
    expect(trendLabel(s)).toBe("unknown");
  });
});

describe("helpers", () => {
  it("maxDrawdown and steadiness", () => {
    expect(maxDrawdown([100, 120, 90, 130])).toBeCloseTo(-0.25);
    expect(steadiness([1, 2, 4, 8, 16])).toBeCloseTo(1);
    expect(steadiness([1, 2, 1, 2, 1, 2])).toBeLessThan(0.2);
  });

  it("labels volatility", () => {
    expect(calmLabel(0.15)).toBe("calm");
    expect(calmLabel(0.3)).toBe("average");
    expect(calmLabel(0.45)).toBe("bumpy");
    expect(calmLabel(0.8)).toBe("wild");
    expect(calmLabel(null)).toBeNull();
  });
});

describe("screen presets", () => {
  const up = computeStockStats(series("UP", 400, (i) => 100 * 1.001 ** i))!;
  const drop = computeStockStats(
    series("DROP", 360, (i) => (i <= 300 ? 100 + i / 3 : 200 * 0.99 ** (i - 300))),
  )!;
  it("each preset has an explanation and a caution", () => {
    for (const p of SCREEN_PRESETS) {
      expect(p.rule.length).toBeGreaterThan(10);
      expect(p.caution.length).toBeGreaterThan(5);
    }
  });
  it("steady climbers and near-high match the steady climb, big drops matches the fall", () => {
    expect(screenPreset("steady").test(up)).toBe(true);
    expect(screenPreset("near-high").test(up)).toBe(true);
    expect(screenPreset("big-drop").test(up)).toBe(false);
    expect(screenPreset("big-drop").test(drop)).toBe(true);
    expect(screenPreset("steady").test(drop)).toBe(false);
  });
  it("sorts with empty values last", () => {
    const young = computeStockStats(series("NEW", 120, (i) => 10 + i))!;
    expect(sortStats([young, up], "y1", "desc").map((s) => s.symbol)).toEqual(["UP", "NEW"]);
    expect(sortStats([young, up], "y1", "asc").map((s) => s.symbol)).toEqual(["UP", "NEW"]);
    expect(sortStats([up, drop], "fromHigh52", "asc")[0]!.symbol).toBe("DROP");
  });
});
