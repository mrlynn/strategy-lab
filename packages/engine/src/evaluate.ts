import type {
  Condition,
  IndicatorSpec,
  Operand,
  PriceField,
  Source,
  StrategySpec,
} from "@strategy-lab/shared";
import {
  atr,
  bbands,
  ema,
  highest,
  lowest,
  macd,
  onDefinedTail,
  rsi,
  sma,
  type Series,
} from "./indicators/index";
import { num } from "./spec/validate";
import type { AdjustedSeries } from "./types";

export type IndicatorValues = Record<string, Record<string, Series>>;

function priceSeries(s: AdjustedSeries, field: PriceField): number[] {
  const a = s.adj;
  switch (field) {
    case "open":
      return a.o;
    case "high":
      return a.h;
    case "low":
      return a.l;
    case "close":
      return a.c;
    case "volume":
      return a.v;
    case "hl2":
    case "hlc3": {
      let cached = derived.get(s);
      if (!cached) {
        cached = {
          hl2: a.h.map((h, i) => (h + a.l[i]!) / 2),
          hlc3: a.h.map((h, i) => (h + a.l[i]! + a.c[i]!) / 3),
        };
        derived.set(s, cached);
      }
      return cached[field];
    }
  }
}

const derived = new WeakMap<AdjustedSeries, { hl2: number[]; hlc3: number[] }>();

/**
 * Computes every declared indicator over the whole series in one pass each.
 * Safe because each indicator is causal (value at i uses only inputs ≤ i),
 * which the truncation tests check.
 */
export function computeIndicators(
  s: AdjustedSeries,
  indicators: Record<string, IndicatorSpec>,
  params: Record<string, number>,
): IndicatorValues {
  const out: IndicatorValues = {};
  const get = (name: string): Record<string, Series> => {
    const done = out[name];
    if (done) return done;
    const spec = indicators[name];
    if (!spec) throw new Error(`Unknown indicator "${name}"`);
    const src = (source: Source | undefined): (number | null)[] => {
      if (source === undefined) return s.adj.c;
      if (typeof source === "string") return priceSeries(s, source);
      const dep = get(source.ref);
      return dep[source.output ?? "value"] ?? dep[Object.keys(dep)[0]!]!;
    };
    const p = (v: Parameters<typeof num>[0] | undefined, d: number) =>
      v === undefined ? d : num(v, params);
    let res: Record<string, Series>;
    switch (spec.type) {
      case "sma":
        res = { value: onDefinedTail(src(spec.source), (v) => sma(v, p(spec.period, 0))) };
        break;
      case "ema":
        res = { value: onDefinedTail(src(spec.source), (v) => ema(v, p(spec.period, 0))) };
        break;
      case "rsi":
        res = { value: onDefinedTail(src(spec.source), (v) => rsi(v, p(spec.period, 14))) };
        break;
      case "highest":
        res = { value: onDefinedTail(src(spec.source), (v) => highest(v, p(spec.period, 0))) };
        break;
      case "lowest":
        res = { value: onDefinedTail(src(spec.source), (v) => lowest(v, p(spec.period, 0))) };
        break;
      case "atr":
        res = { value: atr(s.adj.h, s.adj.l, s.adj.c, p(spec.period, 14)) };
        break;
      case "macd": {
        const values = src(spec.source);
        const parts = ["macd", "signal", "histogram"] as const;
        const r: Record<string, Series> = {};
        for (const part of parts) {
          r[part] = onDefinedTail(
            values,
            (v) => macd(v, p(spec.fast, 12), p(spec.slow, 26), p(spec.signal, 9))[part],
          );
        }
        res = r;
        break;
      }
      case "bbands": {
        const values = src(spec.source);
        const parts = ["upper", "middle", "lower", "bandwidth", "percentB"] as const;
        const r: Record<string, Series> = {};
        for (const part of parts) {
          r[part] = onDefinedTail(
            values,
            (v) => bbands(v, p(spec.period, 20), p(spec.stdDev, 2))[part],
          );
        }
        res = r;
        break;
      }
    }
    out[name] = res;
    return res;
  };
  for (const name of Object.keys(indicators)) get(name);
  return out;
}

/** Live facts about an open position, for exit rules. Prices on the adjusted scale. */
export interface PositionView {
  entryPrice: number;
  barsHeld: number;
  highestCloseSinceEntry: number;
  lowestCloseSinceEntry: number;
  unrealizedPct: number;
}

/**
 * Reads values for one symbol at bar index `i`. It can only look backwards:
 * a negative offset throws, so a rule can never read a bar after i.
 */
export class BarView {
  constructor(
    readonly series: AdjustedSeries,
    readonly indicators: IndicatorValues,
    readonly spec: StrategySpec,
    readonly params: Record<string, number>,
    readonly i: number,
    readonly position?: PositionView,
  ) {}

  at(i: number): BarView {
    if (i > this.i) throw new Error("look-ahead: a rule tried to read a later bar");
    return new BarView(this.series, this.indicators, this.spec, this.params, i, this.position);
  }

  value(o: Operand): number | undefined {
    if ("const" in o) return o.const;
    if ("param" in o) return this.params[o.param];
    if ("position" in o) return this.position?.[o.position];
    if ("op" in o) {
      const a = this.value(o.args[0]);
      const b = this.value(o.args[1]);
      if (a === undefined || b === undefined) return undefined;
      switch (o.op) {
        case "add":
          return a + b;
        case "sub":
          return a - b;
        case "mul":
          return a * b;
        case "div":
          return b === 0 ? undefined : a / b;
      }
    }
    const offset = o.offset ?? 0;
    if (offset < 0) throw new Error("look-ahead: negative offset");
    const k = this.i - offset;
    if (k < 0) return undefined;
    if ("price" in o) return priceSeries(this.series, o.price)[k];
    const ind = this.indicators[o.ref];
    if (!ind) return undefined;
    const line = ind[o.output ?? "value"];
    const v = line?.[k];
    return v == null ? undefined : v;
  }

  /** Three-valued: undefined means "not enough data", which never triggers a trade. */
  test(c: Condition): boolean | undefined {
    const v = (o: Operand) => this.value(o);
    switch (c.op) {
      case "gt":
      case "gte":
      case "lt":
      case "lte":
      case "eq": {
        const a = v(c.left);
        const b = v(c.right);
        if (a === undefined || b === undefined) return undefined;
        if (c.op === "gt") return a > b;
        if (c.op === "gte") return a >= b;
        if (c.op === "lt") return a < b;
        if (c.op === "lte") return a <= b;
        return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
      }
      case "crossesAbove":
      case "crossesBelow": {
        if (this.i < 1) return undefined;
        const prev = this.at(this.i - 1);
        const a = v(c.left);
        const b = v(c.right);
        const pa = prev.value(c.left);
        const pb = prev.value(c.right);
        if (a === undefined || b === undefined || pa === undefined || pb === undefined)
          return undefined;
        return c.op === "crossesAbove" ? a > b && pa <= pb : a < b && pa >= pb;
      }
      case "between": {
        const x = v(c.value);
        const lo = v(c.low);
        const hi = v(c.high);
        if (x === undefined || lo === undefined || hi === undefined) return undefined;
        return lo <= x && x <= hi;
      }
      case "rising":
      case "falling": {
        for (let k = 0; k < c.bars; k++) {
          if (this.i - k - 1 < 0) return undefined;
          const now = this.at(this.i - k).value(c.value);
          const before = this.at(this.i - k - 1).value(c.value);
          if (now === undefined || before === undefined) return undefined;
          if (c.op === "rising" ? !(now > before) : !(now < before)) return false;
        }
        return true;
      }
      case "all": {
        let unknown = false;
        for (const x of c.of) {
          const r = this.test(x);
          if (r === false) return false;
          if (r === undefined) unknown = true;
        }
        return unknown ? undefined : true;
      }
      case "any": {
        let unknown = false;
        for (const x of c.of) {
          const r = this.test(x);
          if (r === true) return true;
          if (r === undefined) unknown = true;
        }
        return unknown ? undefined : false;
      }
      case "not": {
        const r = this.test(c.of);
        return r === undefined ? undefined : !r;
      }
      case "persisted": {
        for (let k = 0; k < c.bars; k++) {
          if (this.i - k < 0) return undefined;
          const r = this.at(this.i - k).test(c.of);
          if (r !== true) return r;
        }
        return true;
      }
    }
  }
}
