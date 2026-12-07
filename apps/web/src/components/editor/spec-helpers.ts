import type {
  Condition,
  IndicatorSpec,
  IndicatorType,
  Num,
  Operand,
  StrategySpec,
} from "@strategy-lab/shared";

/** Pure helpers the rule builder uses to edit a strategy document. */

export const BLANK_SPEC: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY"] },
  indicators: {
    trendAvg: { type: "sma", source: "close", period: 200 },
  },
  rules: {
    entry: [{ op: "gt", left: { price: "close" }, right: { ref: "trendAvg" } }],
    exit: [{ op: "lt", left: { price: "close" }, right: { ref: "trendAvg" } }],
  },
  sizing: { type: "percentEquity", value: 95, rounding: "whole" },
  portfolio: { initialCapital: 100000, maxPositions: 1 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

export const INDICATOR_LABELS: Record<IndicatorType, string> = {
  sma: "Simple moving average (SMA)",
  ema: "Exponential moving average (EMA)",
  rsi: "RSI (0–100 up/down score)",
  macd: "MACD (momentum)",
  atr: "ATR (typical daily move)",
  bbands: "Bollinger Bands",
  highest: "Highest value over N days",
  lowest: "Lowest value over N days",
};

export function defaultIndicator(type: IndicatorType): IndicatorSpec {
  switch (type) {
    case "sma":
    case "ema":
      return { type, source: "close", period: 50 };
    case "rsi":
      return { type, source: "close", period: 14 };
    case "macd":
      return { type, source: "close", fast: 12, slow: 26, signal: 9 };
    case "atr":
      return { type, period: 14 };
    case "bbands":
      return { type, source: "close", period: 20, stdDev: 2 };
    case "highest":
      return { type, source: "high", period: 20 };
    case "lowest":
      return { type, source: "low", period: 20 };
  }
}

/** Number fields each indicator type has, with labels. */
export const INDICATOR_FIELDS: Record<
  IndicatorType,
  { key: string; label: string; dflt: number }[]
> = {
  sma: [{ key: "period", label: "Days", dflt: 50 }],
  ema: [{ key: "period", label: "Days", dflt: 50 }],
  rsi: [{ key: "period", label: "Days", dflt: 14 }],
  atr: [{ key: "period", label: "Days", dflt: 14 }],
  highest: [{ key: "period", label: "Days", dflt: 20 }],
  lowest: [{ key: "period", label: "Days", dflt: 20 }],
  macd: [
    { key: "fast", label: "Fast days", dflt: 12 },
    { key: "slow", label: "Slow days", dflt: 26 },
    { key: "signal", label: "Signal days", dflt: 9 },
  ],
  bbands: [
    { key: "period", label: "Days", dflt: 20 },
    { key: "stdDev", label: "Width (std devs)", dflt: 2 },
  ],
};

/** A name like "sma2" that isn't used yet. */
export function freshName(base: string, taken: Record<string, unknown>): string {
  if (!(base in taken)) return base;
  for (let i = 2; ; i++) if (!(`${base}${i}` in taken)) return `${base}${i}`;
}

/** Deep-replace references to one indicator name with another, everywhere in the spec. */
export function renameRef(spec: StrategySpec, from: string, to: string): StrategySpec {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(o)) out[k] = k === "ref" && x === from ? to : walk(x);
      return out;
    }
    return v;
  };
  const indicators: Record<string, IndicatorSpec> = {};
  for (const [k, v] of Object.entries(spec.indicators)) indicators[k === from ? to : k] = v;
  return walk({ ...spec, indicators }) as StrategySpec;
}

/** Whether any rule, stop or indicator mentions `{ ref: name }` or `{ param: name }`. */
export function isUsed(spec: StrategySpec, key: "ref" | "param", name: string): boolean {
  const { indicators, parameters: _p, ...rest } = spec;
  void _p;
  const scan = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.some(scan);
    if (v && typeof v === "object")
      return Object.entries(v as Record<string, unknown>).some(
        ([k, x]) => (k === key && x === name) || scan(x),
      );
    return false;
  };
  const otherIndicators = Object.entries(indicators)
    .filter(([k]) => key === "param" || k !== name)
    .map(([, v]) => v);
  return scan(rest) || scan(otherIndicators);
}

export const COMPARE_OPS = {
  gt: "is above",
  gte: "is at or above",
  lt: "is below",
  lte: "is at or below",
  crossesAbove: "crosses above",
  crossesBelow: "crosses below",
  rising: "has risen for",
  falling: "has fallen for",
} as const;
export type SimpleOp = keyof typeof COMPARE_OPS;

/** Conditions the builder can edit directly; the rest are edited in JSON. */
export function isSimple(c: Condition): boolean {
  if (c.op === "rising" || c.op === "falling") return isSimpleOperand(c.value);
  if (c.op in COMPARE_OPS && "left" in c)
    return isSimpleOperand(c.left) && isSimpleOperand(c.right);
  return false;
}

export function isSimpleOperand(o: Operand): boolean {
  return !("op" in o);
}

/** Switch a condition to another simple operator, keeping its operands where possible. */
export function changeOp(c: Condition, op: SimpleOp): Condition {
  const first: Operand = "left" in c ? c.left : "value" in c ? c.value : { price: "close" };
  const second: Operand = "right" in c ? c.right : { const: 0 };
  if (op === "rising" || op === "falling")
    return { op, value: first, bars: "bars" in c ? c.bars : 3 };
  return { op, left: first, right: second } as Condition;
}

export const numValue = (
  n: Num | undefined,
  params: StrategySpec["parameters"],
  dflt = 0,
): number =>
  n === undefined ? dflt : typeof n === "number" ? n : (params?.[n.param]?.default ?? dflt);

/** Whether parsed JSON is shaped enough like a strategy for the builder to render it. */
export function looksLikeSpec(v: unknown): v is StrategySpec {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  const rules = s.rules as Record<string, unknown> | undefined;
  return (
    typeof s.universe === "object" &&
    typeof s.indicators === "object" &&
    s.indicators !== null &&
    !!rules &&
    Array.isArray(rules.entry) &&
    Array.isArray(rules.exit) &&
    typeof s.sizing === "object" &&
    typeof s.portfolio === "object" &&
    typeof s.costs === "object"
  );
}
