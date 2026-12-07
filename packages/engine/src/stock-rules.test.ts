import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { validateStrategy } from "./spec/validate";
import { STOCK_RULES } from "./stock-rules";
import type { RawBar } from "./types";

function bars(n = 900): RawBar[] {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2018, 0, 1));
  let price = 50;
  let i = 0;
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) {
      const o = price;
      price = Math.max(5, price * (1 + 0.0005 + 0.02 * Math.sin(i / 19) + 0.008 * Math.sin(i / 4)));
      out.push({
        date: d.toISOString().slice(0, 10),
        o,
        h: Math.max(o, price) * 1.005,
        l: Math.min(o, price) * 0.995,
        c: price,
        v: 1e6,
      });
      i++;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

describe("rules to try on one stock", () => {
  const data = bars();
  for (const rule of STOCK_RULES) {
    it(`${rule.id} is valid, trades only that stock and is judged against holding it`, () => {
      const spec = rule.spec("ACME");
      expect(validateStrategy(spec).errors).toEqual([]);
      expect(spec.universe).toEqual({ type: "symbols", symbols: ["ACME"] });
      expect(spec.benchmark).toBe("ACME");
      const r = runBacktest({
        spec,
        bars: { ACME: data },
        actions: [],
        range: { start: data[0]!.date, end: data.at(-1)!.date },
      });
      expect(r.trades.length).toBeGreaterThan(0);
      expect(new Set(r.trades.map((t) => t.symbol))).toEqual(new Set(["ACME"]));
      expect(r.benchmark?.symbol ?? spec.benchmark).toBe("ACME");
    });
  }

  it("doesn't change the shared examples", () => {
    STOCK_RULES[1]!.spec("ACME");
    expect(STOCK_RULES[1]!.spec("ZZZ").universe).toEqual({ type: "symbols", symbols: ["ZZZ"] });
  });
});
