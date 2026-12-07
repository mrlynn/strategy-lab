import { describe, expect, it } from "vitest";
import { atr } from "./atr";
import { bbands } from "./bbands";
import { ema } from "./ema";
import { macd } from "./macd";
import { highest, lowest } from "./rolling";
import { rsi } from "./rsi";
import { sma } from "./sma";
import type { Series } from "./series";

/** Deterministic pseudo-random walk so tests never depend on Math.random. */
function walk(n: number, seed = 7): { o: number[]; h: number[]; l: number[]; c: number[] } {
  let x = seed;
  const rnd = () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
  const c: number[] = [];
  const o: number[] = [];
  const h: number[] = [];
  const l: number[] = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const open = p * (1 + (rnd() - 0.5) * 0.01);
    p = p * (1 + (rnd() - 0.5) * 0.04);
    o.push(open);
    c.push(p);
    h.push(Math.max(open, p) * (1 + rnd() * 0.01));
    l.push(Math.min(open, p) * (1 - rnd() * 0.01));
  }
  return { o, h, l, c };
}

describe("ema", () => {
  it("seeds with the SMA, then smooths with alpha = 2/(n+1)", () => {
    const out = ema([1, 2, 3, 4, 5], 3);
    expect(out.slice(0, 2)).toEqual([null, null]);
    expect(out[2]).toBeCloseTo(2);
    expect(out[3]).toBeCloseTo(0.5 * 4 + 0.5 * 2);
    expect(out[4]).toBeCloseTo(0.5 * 5 + 0.5 * 3);
  });
});

describe("rsi", () => {
  it("is 100 when the price only rises and 0 when it only falls", () => {
    expect(rsi([1, 2, 3, 4, 5], 3)[4]).toBe(100);
    expect(rsi([5, 4, 3, 2, 1], 3)[4]).toBe(0);
  });
  it("matches a hand calculation", () => {
    // changes: +2, -1, +1 -> avg gain 1, avg loss 1/3 -> RS 3 -> RSI 75
    const out = rsi([10, 12, 11, 12], 3);
    expect(out[3]).toBeCloseTo(75);
    // next change -2: gain (1*2+0)/3 = 2/3, loss (1/3*2+2)/3 = 8/9 -> RS 0.75 -> RSI 42.857
    expect(rsi([10, 12, 11, 12, 10], 3)[4]).toBeCloseTo(42.857, 2);
  });
});

describe("atr", () => {
  it("averages true ranges, using the prior close for gaps", () => {
    const h = [10, 12, 11, 15];
    const l = [9, 10, 9, 13];
    const c = [9.5, 11, 10, 14];
    // TR1 = max(2, |12-9.5|, |10-9.5|) = 2.5; TR2 = max(2, 0, 2) = 2; TR3 = max(2, 5, 3) = 5
    const out = atr(h, l, c, 2);
    expect(out[2]).toBeCloseTo((2.5 + 2) / 2);
    expect(out[3]).toBeCloseTo((2.25 * 1 + 5) / 2);
  });
});

describe("bbands", () => {
  it("uses population standard deviation", () => {
    const b = bbands([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    // mean 5, population sd 2
    expect(b.middle[7]).toBeCloseTo(5);
    expect(b.upper[7]).toBeCloseTo(9);
    expect(b.lower[7]).toBeCloseTo(1);
    expect(b.percentB[7]).toBeCloseTo(1);
  });
});

describe("highest / lowest", () => {
  it("include the current bar", () => {
    expect(highest([1, 3, 2, 5, 4], 2)).toEqual([null, 3, 3, 5, 5]);
    expect(lowest([1, 3, 2, 5, 4], 2)).toEqual([null, 1, 2, 2, 4]);
    expect(highest([5, 4, 3, 2, 1], 3)).toEqual([null, null, 5, 4, 3]);
  });
});

describe("macd", () => {
  it("is the fast EMA minus the slow EMA", () => {
    const { c } = walk(100);
    const m = macd(c, 3, 6, 4);
    const f = ema(c, 3);
    const s = ema(c, 6);
    expect(m.macd[50]).toBeCloseTo(f[50]! - s[50]!);
    expect(m.signal[7]).toBeNull();
    expect(m.signal[8]).not.toBeNull();
  });
});

// B3: every indicator must be causal. Computing on bars[0..t] must give the
// same value at t as computing on the whole series. If this fails, the engine
// could be peeking at the future.
describe("truncation test (no look-ahead) for every indicator", () => {
  const data = walk(300);
  const cases: Record<string, (d: typeof data) => Series[]> = {
    sma: (d) => [sma(d.c, 20)],
    ema: (d) => [ema(d.c, 20)],
    rsi: (d) => [rsi(d.c, 14)],
    macd: (d) => Object.values(macd(d.c)),
    atr: (d) => [atr(d.h, d.l, d.c, 14)],
    bbands: (d) => Object.values(bbands(d.c)),
    highest: (d) => [highest(d.c, 20)],
    lowest: (d) => [lowest(d.c, 20)],
  };
  for (const [name, fn] of Object.entries(cases)) {
    it(name, () => {
      const full = fn(data);
      for (const t of [0, 5, 19, 20, 33, 120, 299]) {
        const cut = {
          o: data.o.slice(0, t + 1),
          h: data.h.slice(0, t + 1),
          l: data.l.slice(0, t + 1),
          c: data.c.slice(0, t + 1),
        };
        const partial = fn(cut);
        full.forEach((series, k) => {
          const a = series[t];
          const b = partial[k]![t];
          if (a == null) expect(b).toBeNull();
          else expect(b).toBeCloseTo(a, 9);
        });
      }
    });
  }
});
