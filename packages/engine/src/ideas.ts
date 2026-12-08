import type {
  Condition,
  Idea,
  IdeaCondition,
  IndicatorSpec,
  Operand,
  Stops,
  StrategySpec,
} from "@strategy-lab/shared";

/**
 * Turns an idea written in the assistant's small rule vocabulary into a full
 * strategy in the JSON rule format. Everything the model can't get wrong
 * (costs, fills, sizing, the benchmark) is set here, not by the model.
 */

const clampInt = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

const CLOSE: Operand = { price: "close" };

function compileCondition(c: IdeaCondition, ind: Record<string, IndicatorSpec>): Condition {
  const avg = (days: number) => {
    const d = clampInt(days, 2, 300);
    const key = `avg${d}`;
    ind[key] = { type: "sma", source: "close", period: d };
    return { ref: key } satisfies Operand;
  };
  const rsi = () => {
    ind.rsi14 = { type: "rsi", source: "close", period: 14 };
    return { ref: "rsi14" } satisfies Operand;
  };
  const macd = (output: "macd" | "signal") => {
    ind.macd = { type: "macd", source: "close" };
    return { ref: "macd", output } satisfies Operand;
  };
  const band = (output: "upper" | "lower") => {
    ind.bands = { type: "bbands", source: "close", period: 20, stdDev: 2 };
    return { ref: "bands", output } satisfies Operand;
  };
  const extreme = (type: "highest" | "lowest", days: number) => {
    const d = clampInt(days, 5, 300);
    const key = `${type === "highest" ? "high" : "low"}${d}`;
    ind[key] = { type, source: "close", period: d };
    // Compare with the extreme of the days before today, not including today.
    return { ref: key, offset: 1 } satisfies Operand;
  };
  const ago = (days: number, factor: number): Operand => ({
    op: "mul",
    args: [{ price: "close", offset: clampInt(days, 1, 250) }, { const: factor }],
  });

  switch (c.kind) {
    case "priceAboveAverage":
      return { op: "gt", left: CLOSE, right: avg(c.days) };
    case "priceBelowAverage":
      return { op: "lt", left: CLOSE, right: avg(c.days) };
    case "priceCrossesAboveAverage":
      return { op: "crossesAbove", left: CLOSE, right: avg(c.days) };
    case "priceCrossesBelowAverage":
      return { op: "crossesBelow", left: CLOSE, right: avg(c.days) };
    case "averageCrossesAbove":
    case "averageCrossesBelow": {
      let fast = clampInt(c.fastDays, 2, 300);
      let slow = clampInt(c.slowDays, 2, 300);
      if (fast === slow) slow = Math.min(300, fast * 2);
      if (fast > slow) [fast, slow] = [slow, fast];
      return {
        op: c.kind === "averageCrossesAbove" ? "crossesAbove" : "crossesBelow",
        left: avg(fast),
        right: avg(slow),
      };
    }
    case "rsiBelow":
      return { op: "lt", left: rsi(), right: { const: clamp(c.level, 1, 99) } };
    case "rsiAbove":
      return { op: "gt", left: rsi(), right: { const: clamp(c.level, 1, 99) } };
    case "newHigh":
      return { op: "gt", left: CLOSE, right: extreme("highest", c.days) };
    case "newLow":
      return { op: "lt", left: CLOSE, right: extreme("lowest", c.days) };
    case "droppedPercent":
      return { op: "lte", left: CLOSE, right: ago(c.days, 1 - clamp(c.percent, 0.5, 90) / 100) };
    case "rosePercent":
      return { op: "gte", left: CLOSE, right: ago(c.days, 1 + clamp(c.percent, 0.5, 500) / 100) };
    case "macdCrossesAbove":
      return { op: "crossesAbove", left: macd("macd"), right: macd("signal") };
    case "macdCrossesBelow":
      return { op: "crossesBelow", left: macd("macd"), right: macd("signal") };
    case "belowLowerBand":
      return { op: "lt", left: CLOSE, right: band("lower") };
    case "aboveUpperBand":
      return { op: "gt", left: CLOSE, right: band("upper") };
  }
}

export interface CompiledIdea {
  spec: StrategySpec;
  /** Things the app changed or added, in plain English. */
  notes: string[];
}

export function compileIdea(idea: Idea): CompiledIdea {
  const notes: string[] = [];
  const symbols = [...new Set(idea.symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (!symbols.length) throw new Error("The idea needs at least one ticker to test on.");
  if (!idea.buyWhen.length) throw new Error("The idea needs at least one condition for buying.");

  const indicators: Record<string, IndicatorSpec> = {};
  const entry = idea.buyWhen.map((c) => compileCondition(c, indicators));
  const exit = idea.sellWhen.map((c) => compileCondition(c, indicators));

  const stops: Stops = {};
  const pctStop = (v: number | null) =>
    v != null && Number.isFinite(v) && v > 0
      ? { type: "percent" as const, value: clamp(v, 0.5, 90) }
      : undefined;
  const sl = pctStop(idea.stopLossPercent);
  const ts = pctStop(idea.trailingStopPercent);
  const tp =
    idea.takeProfitPercent != null && idea.takeProfitPercent > 0
      ? { type: "percent" as const, value: clamp(idea.takeProfitPercent, 0.5, 1000) }
      : undefined;
  if (sl) stops.stopLoss = sl;
  if (ts) stops.trailingStop = { ...ts, anchor: "highestClose" };
  if (tp) stops.takeProfit = tp;
  if (idea.maxDaysHeld != null && idea.maxDaysHeld > 0)
    stops.timeStop = { maxBars: clampInt(idea.maxDaysHeld, 1, 1000) };

  if (!exit.length && !Object.keys(stops).length)
    notes.push("Nothing in the idea says when to sell, so once it buys it holds to the end.");

  const n = symbols.length;
  const single = n === 1;
  const spec: StrategySpec = {
    schemaVersion: 1,
    universe: { type: "symbols", symbols },
    indicators,
    rules: { entry, exit },
    sizing: { type: "percentEquity", value: single ? 95 : Math.floor(95 / n), rounding: "whole" },
    portfolio: { initialCapital: 100000, maxPositions: n },
    ...(Object.keys(stops).length ? { stops } : {}),
    costs: { commission: { perTrade: 1 }, slippageBps: 5 },
    execution: { fillAt: "nextOpen", stopTrigger: "close" },
    benchmark: single ? symbols[0]! : "SPY",
  };
  notes.push(
    single
      ? `The result is compared with simply holding ${symbols[0]} the whole time.`
      : "Each ticker gets an equal slot, and the result is compared with holding the S&P 500 fund (SPY).",
  );
  return { spec, notes };
}
