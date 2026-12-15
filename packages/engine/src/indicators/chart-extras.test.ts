import { describe, expect, it } from "vitest";
import { adx, donchian, obv, parabolicSar, stochastic, supertrend } from "./chart-extras";

/** A steady climb: every day a little higher than the last. */
function climb(n: number, start = 100, step = 1) {
  const c = Array.from({ length: n }, (_, i) => start + i * step);
  return { h: c.map((v) => v + 0.5), l: c.map((v) => v - 0.5), c };
}

describe("stochastic", () => {
  it("is 100 when every close is the top of its range, and has the right warm-up", () => {
    const { h, l, c } = climb(30);
    const hi = c.slice();
    const { k, d } = stochastic(hi, l, c, 14, 3, 3);
    // raw %K starts at 13, %K (3-day avg) at 15, %D at 17
    expect(k[14]).toBeNull();
    expect(k[15]).toBeCloseTo(100);
    expect(d[16]).toBeNull();
    expect(d[17]).toBeCloseTo(100);
    expect(h.length).toBe(30);
  });

  it("is 50 on a flat range and stays between 0 and 100", () => {
    const flat = Array(20).fill(10);
    expect(stochastic(flat, flat, flat).k[19]).toBe(50);
    const { h, l, c } = climb(40);
    const down = c.map((v, i) => (i % 3 === 0 ? v - 5 : v));
    for (const v of stochastic(h, l, down).k) if (v != null) expect(v).toBeGreaterThanOrEqual(0);
  });
});

describe("adx", () => {
  it("reads a strong uptrend: high ADX, +DI well above −DI", () => {
    const { h, l, c } = climb(60);
    const out = adx(h, l, c, 14);
    expect(out.plusDi[13]).toBeNull();
    expect(out.plusDi[14]).not.toBeNull();
    expect(out.adx[26]).toBeNull();
    expect(out.adx[27]).not.toBeNull();
    expect(out.adx[59]!).toBeGreaterThan(50);
    expect(out.plusDi[59]!).toBeGreaterThan(out.minusDi[59]!);
  });
});

describe("obv", () => {
  it("adds volume on up days and subtracts it on down days", () => {
    expect(obv([10, 11, 10.5, 10.5, 12], [100, 200, 50, 70, 10])).toEqual([0, 200, 150, 150, 160]);
  });
});

describe("supertrend", () => {
  it("sits below the price in an uptrend and flips when the price falls through it", () => {
    const up = climb(30);
    const fall = Array.from({ length: 10 }, (_, i) => 129 - (i + 1) * 4);
    const c = [...up.c, ...fall];
    const h = c.map((v) => v + 0.5);
    const l = c.map((v) => v - 0.5);
    const st = supertrend(h, l, c, 10, 3);
    expect(st.value[9]).toBeNull();
    expect(st.up[29]).toBe(true);
    expect(st.value[29]!).toBeLessThan(c[29]!);
    expect(st.up.at(-1)).toBe(false);
    expect(st.value.at(-1)!).toBeGreaterThan(c.at(-1)!);
  });
});

describe("parabolicSar", () => {
  it("trails under the lows in an uptrend and accelerates", () => {
    const { h, l, c } = climb(30);
    const s = parabolicSar(h, l, c);
    for (let i = 2; i < 30; i++) {
      expect(s.up[i]).toBe(true);
      expect(s.value[i]!).toBeLessThanOrEqual(l[i]!);
    }
    // the gap to the price shrinks as the acceleration builds
    expect(c[29]! - s.value[29]!).toBeLessThan(c[5]! - s.value[5]!);
  });

  it("flips above the price after a sharp drop", () => {
    const { h, l, c } = climb(15);
    const c2 = [...c, 100, 95];
    const s = parabolicSar([...h, 100.5, 95.5], [...l, 99.5, 94.5], c2);
    expect(s.up.at(-1)).toBe(false);
    expect(s.value.at(-1)!).toBeGreaterThan(c2.at(-1)!);
  });
});

describe("donchian", () => {
  it("is the high and low of the last N days and their midpoint", () => {
    const out = donchian([5, 7, 6, 4], [1, 2, 3, 2], 3);
    expect(out.upper).toEqual([null, null, 7, 7]);
    expect(out.lower).toEqual([null, null, 1, 2]);
    expect(out.middle).toEqual([null, null, 4, 4.5]);
  });
});
