import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { AGGRESSIVE_EXAMPLES } from "./aggressive";
import { LEARNING_EXAMPLES } from "./examples";
import { validateStrategy } from "./spec/validate";
import type { RawBar } from "./types";

/** A wavy, slowly rising price path so every example gets a chance to trade. */
function syntheticBars(seed: number, n = 900): RawBar[] {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2018, 0, 1));
  let price = 100;
  let i = 0;
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) {
      const drift =
        0.0004 + 0.012 * Math.sin((i + seed * 17) / 23) + 0.006 * Math.sin((i * 7 + seed) / 5);
      const o = price;
      price = Math.max(5, price * (1 + drift));
      out.push({
        date: d.toISOString().slice(0, 10),
        o,
        h: Math.max(o, price) * 1.004,
        l: Math.min(o, price) * 0.996,
        c: price,
        v: 1_000_000,
      });
      i++;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

describe("learning and aggressive examples", () => {
  for (const ex of [...LEARNING_EXAMPLES, ...AGGRESSIVE_EXAMPLES]) {
    it(`${ex.id} is valid and trades on synthetic data`, () => {
      const check = validateStrategy(ex.spec);
      expect(check.errors).toEqual([]);
      if (ex.spec.universe.type !== "symbols") throw new Error("symbols only");
      const symbols = [...new Set([...ex.spec.universe.symbols, ex.spec.benchmark])];
      const bars = Object.fromEntries(symbols.map((s, k) => [s, syntheticBars(k)]));
      const result = runBacktest({
        spec: ex.spec,
        bars,
        actions: [],
        range: { start: "2018-01-01", end: "2021-06-30" },
      });
      expect(result.trades.length).toBeGreaterThan(0);
      for (const t of result.trades) expect(t.entry.why.length).toBeGreaterThan(10);
    });
  }
});
