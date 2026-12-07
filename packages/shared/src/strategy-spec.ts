/**
 * JSON strategy rule format, schemaVersion 1.
 * Spec: specs/strategy-rule-format.md (project files). Keep the two in step.
 */

export type PriceField = "open" | "high" | "low" | "close" | "volume" | "hl2" | "hlc3";

/** A literal or a reference to a declared parameter (for sweeps). */
export type Num = number | { param: string };

// ---------- Operands ----------
export type Operand =
  | { price: PriceField; offset?: number }
  | { ref: string; output?: string; offset?: number }
  | { const: number }
  | { param: string }
  | { op: "add" | "sub" | "mul" | "div"; args: [Operand, Operand] }
  | { position: PositionField };

export type PositionField =
  | "entryPrice"
  | "barsHeld"
  | "highestCloseSinceEntry"
  | "lowestCloseSinceEntry"
  | "unrealizedPct";

// ---------- Conditions ----------
export type CompareOp = "gt" | "gte" | "lt" | "lte" | "eq";

export type Condition =
  | { op: CompareOp; left: Operand; right: Operand }
  | { op: "crossesAbove" | "crossesBelow"; left: Operand; right: Operand }
  | { op: "between"; value: Operand; low: Operand; high: Operand }
  | { op: "rising" | "falling"; value: Operand; bars: number }
  | { op: "all" | "any"; of: Condition[] }
  | { op: "not"; of: Condition }
  | { op: "persisted"; of: Condition; bars: number };

// ---------- Indicators ----------
export type Source = PriceField | { ref: string; output?: string };

export type IndicatorSpec =
  | { type: "sma" | "ema"; source?: Source; period: Num }
  | { type: "rsi"; source?: Source; period?: Num }
  | { type: "macd"; source?: Source; fast?: Num; slow?: Num; signal?: Num }
  | { type: "atr"; period?: Num }
  | { type: "bbands"; source?: Source; period?: Num; stdDev?: Num }
  | { type: "highest" | "lowest"; source?: Source; period: Num };

export type IndicatorType = IndicatorSpec["type"];

export const INDICATOR_OUTPUTS = {
  sma: ["value"],
  ema: ["value"],
  rsi: ["value"],
  atr: ["value"],
  highest: ["value"],
  lowest: ["value"],
  macd: ["macd", "signal", "histogram"],
  bbands: ["upper", "middle", "lower", "bandwidth", "percentB"],
} as const satisfies Record<IndicatorType, readonly string[]>;

// ---------- Parameters ----------
export interface ParameterSpec {
  default: number;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  description?: string;
}

// ---------- Sizing ----------
export type Sizing = (
  | { type: "percentEquity"; value: Num }
  | { type: "fixedNotional"; value: Num }
  | { type: "fixedShares"; value: Num }
  | { type: "riskPercent"; value: Num; stopDistance: Operand }
) & { rounding?: "whole" | "fractional" };

export interface Portfolio {
  initialCapital: number;
  maxPositions: number;
  rankBy?: { value: Operand; order: "asc" | "desc" };
}

// ---------- Stops ----------
export type Distance = { type: "percent"; value: Num } | { type: "atr"; ref: string; multiple: Num };

export interface Stops {
  stopLoss?: Distance;
  takeProfit?: Distance;
  trailingStop?: Distance & { anchor?: "highestClose" | "highestHigh" };
  timeStop?: { maxBars: Num };
}

// ---------- Costs & execution ----------
export interface Costs {
  commission: { perTrade?: number; perShare?: number; percent?: number; min?: number };
  /** 1 basis point = 0.01%. 5 bps on a $100 share = 5 cents worse per share. */
  slippageBps: number;
}

export interface Execution {
  fillAt: "nextOpen";
  stopTrigger: "close" | "intrabar";
}

// ---------- Universe ----------
export type Universe = { type: "symbols"; symbols: string[] } | { type: "named"; id: string };

// ---------- The spec ----------
export interface StrategySpec {
  schemaVersion: 1;
  universe: Universe;
  parameters?: Record<string, ParameterSpec>;
  indicators: Record<string, IndicatorSpec>;
  rules: {
    /** Implicit AND: every condition must be true to buy. */
    entry: Condition[];
    /** Implicit OR: any true condition sells. May be empty if stops cover exits. */
    exit: Condition[];
  };
  sizing: Sizing;
  portfolio: Portfolio;
  stops?: Stops;
  costs: Costs;
  execution: Execution;
  /** Default "SPY". */
  benchmark: string;
}

/** What the editor sends; name/description go to the `strategies` doc. */
export interface StrategyDraft extends StrategySpec {
  name: string;
  description?: string;
}
