import type { Condition, IndicatorSpec, Num, Operand, StrategySpec } from "@strategy-lab/shared";

/**
 * Turns rules into plain English, e.g.
 * "the 50-day simple moving average of the close crosses above the 200-day simple moving average".
 * Used for trade explanations and the strategy summary.
 */

const FIELD: Record<string, string> = {
  open: "opening price",
  high: "high",
  low: "low",
  close: "closing price",
  volume: "volume",
  hl2: "midpoint of the high and low",
  hlc3: "average of the high, low and close",
};

const POS: Record<string, string> = {
  entryPrice: "the price paid",
  barsHeld: "the number of days held",
  highestCloseSinceEntry: "the highest close since buying",
  lowestCloseSinceEntry: "the lowest close since buying",
  unrealizedPct: "the open gain or loss in %",
};

function n(v: Num | undefined, params: Record<string, number>, dflt?: number): string {
  if (v === undefined) return String(dflt);
  if (typeof v === "number") return String(v);
  return String(params[v.param] ?? v.param);
}

function ago(offset = 0): string {
  if (offset === 0) return "";
  if (offset === 1) return " yesterday";
  return ` ${offset} days ago`;
}

export function describeIndicator(
  spec: IndicatorSpec,
  params: Record<string, number>,
  indicators: Record<string, IndicatorSpec>,
): string {
  const src = "source" in spec && spec.source !== undefined ? spec.source : "close";
  const of =
    typeof src === "string"
      ? src === "close"
        ? ""
        : ` of the ${FIELD[src] ?? src}`
      : ` of the ${indicators[src.ref] ? describeIndicator(indicators[src.ref]!, params, indicators) : src.ref}`;
  switch (spec.type) {
    case "sma":
      return `${n(spec.period, params)}-day simple moving average${of}`;
    case "ema":
      return `${n(spec.period, params)}-day exponential moving average${of}`;
    case "rsi":
      return `${n(spec.period, params, 14)}-day RSI${of}`;
    case "macd":
      return `MACD (${n(spec.fast, params, 12)}/${n(spec.slow, params, 26)}/${n(spec.signal, params, 9)})${of}`;
    case "atr":
      return `${n(spec.period, params, 14)}-day average true range`;
    case "bbands":
      return `${n(spec.period, params, 20)}-day Bollinger Bands (${n(spec.stdDev, params, 2)} std dev)${of}`;
    case "highest":
      return `${n(spec.period, params)}-day high${of}`;
    case "lowest":
      return `${n(spec.period, params)}-day low${of}`;
  }
}

export function describeOperand(
  o: Operand,
  spec: StrategySpec,
  params: Record<string, number>,
): string {
  if ("price" in o) return `the ${FIELD[o.price] ?? o.price}${ago(o.offset)}`;
  if ("ref" in o) {
    const ind = spec.indicators[o.ref];
    const base = ind ? describeIndicator(ind, params, spec.indicators) : o.ref;
    const out = o.output && o.output !== "value" ? ` (${o.output} line)` : "";
    return `the ${base}${out}${ago(o.offset)}`;
  }
  if ("const" in o) return String(o.const);
  if ("param" in o) return String(params[o.param] ?? o.param);
  if ("position" in o) return POS[o.position] ?? o.position;
  const [a, b] = o.args.map((x) => describeOperand(x, spec, params));
  if (o.op === "mul" && "const" in o.args[0]) return `${o.args[0].const} × ${b}`;
  const sym = { add: "+", sub: "−", mul: "×", div: "÷" }[o.op];
  return `(${a} ${sym} ${b})`;
}

export function describeCondition(
  c: Condition,
  spec: StrategySpec,
  params: Record<string, number>,
): string {
  const d = (o: Operand) => describeOperand(o, spec, params);
  switch (c.op) {
    case "gt":
      return `${d(c.left)} is above ${d(c.right)}`;
    case "gte":
      return `${d(c.left)} is at or above ${d(c.right)}`;
    case "lt":
      return `${d(c.left)} is below ${d(c.right)}`;
    case "lte":
      return `${d(c.left)} is at or below ${d(c.right)}`;
    case "eq":
      return `${d(c.left)} equals ${d(c.right)}`;
    case "crossesAbove":
      return `${d(c.left)} crosses above ${d(c.right)}`;
    case "crossesBelow":
      return `${d(c.left)} crosses below ${d(c.right)}`;
    case "between":
      return `${d(c.value)} is between ${d(c.low)} and ${d(c.high)}`;
    case "rising":
      return `${d(c.value)} has risen ${c.bars} day${c.bars === 1 ? "" : "s"} in a row`;
    case "falling":
      return `${d(c.value)} has fallen ${c.bars} day${c.bars === 1 ? "" : "s"} in a row`;
    case "all":
      return c.of.map((x) => describeCondition(x, spec, params)).join(", and ");
    case "any":
      return `either ${c.of.map((x) => describeCondition(x, spec, params)).join(", or ")}`;
    case "not":
      return `it's not true that ${describeCondition(c.of, spec, params)}`;
    case "persisted":
      return `for ${c.bars} days straight, ${describeCondition(c.of, spec, params)}`;
  }
}

/** A short paragraph describing the whole strategy. */
export function describeStrategy(spec: StrategySpec, params: Record<string, number>): string[] {
  const lines: string[] = [];
  const syms =
    spec.universe.type === "symbols" ? spec.universe.symbols.join(", ") : spec.universe.id;
  lines.push(`Trades: ${syms}.`);
  lines.push(
    `Buy at the next day's open when ${spec.rules.entry.map((c) => describeCondition(c, spec, params)).join(", and ")}.`,
  );
  if (spec.rules.exit.length)
    lines.push(
      `Sell at the next day's open when ${spec.rules.exit.map((c) => describeCondition(c, spec, params)).join(", or when ")}.`,
    );
  const st = spec.stops ?? {};
  const dist = (
    x: { type: "percent"; value: Num } | { type: "atr"; ref: string; multiple: Num },
  ) =>
    x.type === "percent"
      ? `${n(x.value, params)}%`
      : `${n(x.multiple, params)}× the average daily range`;
  if (st.stopLoss)
    lines.push(`Stop loss: sell if the close falls ${dist(st.stopLoss)} below the price paid.`);
  if (st.trailingStop)
    lines.push(
      `Trailing stop: sell if the close falls ${dist(st.trailingStop)} below its best ${st.trailingStop.anchor === "highestHigh" ? "high" : "close"} since buying.`,
    );
  if (st.takeProfit)
    lines.push(`Take profit: sell if the close rises ${dist(st.takeProfit)} above the price paid.`);
  if (st.timeStop)
    lines.push(`Time stop: sell after ${n(st.timeStop.maxBars, params)} trading days.`);
  const sz = spec.sizing;
  const sv = n(sz.value, params);
  lines.push(
    sz.type === "percentEquity"
      ? `Each buy uses ${sv}% of the account's value.`
      : sz.type === "fixedNotional"
        ? `Each buy uses $${sv}.`
        : sz.type === "fixedShares"
          ? `Each buy is ${sv} shares.`
          : `Each buy risks ${sv}% of the account between the entry and the stop distance.`,
  );
  lines.push(
    `At most ${spec.portfolio.maxPositions} position${spec.portfolio.maxPositions === 1 ? "" : "s"} at once, starting with $${spec.portfolio.initialCapital.toLocaleString("en-US")}.`,
  );
  const c = spec.costs.commission;
  lines.push(
    `Costs: ${spec.costs.slippageBps} bps slippage per fill (${(spec.costs.slippageBps / 100).toFixed(2)}% worse price) and ${c.perTrade ? `$${c.perTrade}` : "$0"} commission per trade${c.perShare ? ` plus $${c.perShare}/share` : ""}${c.percent ? ` plus ${c.percent}%` : ""}.`,
  );
  return lines;
}
