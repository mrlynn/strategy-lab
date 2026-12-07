import type { StrategySpec } from "@strategy-lab/shared";

/**
 * Livelier strategies for a play-money pot. Each concentrates money in a few
 * holdings and trades more than buying and holding, which means bigger
 * swings both ways. They are examples to test, not recommendations.
 */
export interface AggressiveExample {
  id: string;
  name: string;
  tagline: string;
  idea: string;
  /** Plain-English risks, honest about the downside. */
  risks: string[];
  /** Rough trades per year on the default list, to set expectations. */
  pace: string;
  terms: string[];
  spec: StrategySpec;
}

const FUNDS = ["QQQ", "IWM", "XLK", "XLF", "XLE", "XLV", "XLI", "XLP", "XLY", "XLU", "XLB"];

const base = {
  schemaVersion: 1 as const,
  costs: { commission: { perTrade: 0 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen" as const, stopTrigger: "close" as const },
  benchmark: "SPY",
};

/** Hold the 3 strongest funds of the last 3 months while they stay in an uptrend. */
const MOMENTUM: StrategySpec = {
  ...base,
  universe: { type: "symbols", symbols: FUNDS },
  parameters: {
    exitAvg: {
      default: 50,
      min: 20,
      max: 100,
      step: 10,
      integer: true,
      description: "Sell when the price closes below this many days' average",
    },
  },
  indicators: {
    exitLine: { type: "sma", source: "close", period: { param: "exitAvg" } },
    trend: { type: "sma", source: "close", period: 200 },
  },
  rules: {
    entry: [
      { op: "gt", left: { price: "close" }, right: { ref: "trend" } },
      { op: "gt", left: { price: "close" }, right: { ref: "exitLine" } },
      {
        op: "gt",
        left: { op: "div", args: [{ price: "close" }, { price: "close", offset: 63 }] },
        right: { const: 1 },
      },
    ],
    exit: [{ op: "lt", left: { price: "close" }, right: { ref: "exitLine" } }],
  },
  sizing: { type: "percentEquity", value: 32, rounding: "whole" },
  portfolio: {
    initialCapital: 10000,
    maxPositions: 3,
    rankBy: {
      value: { op: "div", args: [{ price: "close" }, { price: "close", offset: 63 }] },
      order: "desc",
    },
  },
};

/** Two big bets on funds hitting a new one-year high, cut after a 10% pullback. */
const NEW_HIGHS: StrategySpec = {
  ...base,
  universe: { type: "symbols", symbols: FUNDS },
  parameters: {
    highDays: {
      default: 252,
      min: 50,
      max: 252,
      step: 50,
      integer: true,
      description: "Buy on a close above the highest high of this many days (252 is a year)",
    },
    trailPct: {
      default: 10,
      min: 5,
      max: 25,
      step: 1,
      description: "Sell after the price falls this % from its best close",
    },
  },
  indicators: {
    yearHigh: { type: "highest", source: "high", period: { param: "highDays" } },
  },
  rules: {
    entry: [{ op: "gt", left: { price: "close" }, right: { ref: "yearHigh", offset: 1 } }],
    exit: [],
  },
  stops: {
    trailingStop: { type: "percent", value: { param: "trailPct" }, anchor: "highestClose" },
  },
  sizing: { type: "percentEquity", value: 48, rounding: "whole" },
  portfolio: { initialCapital: 10000, maxPositions: 2 },
};

/** Very short trades: buy a 2-day plunge in an uptrend, sell on the first bounce. */
const FAST_DIPS: StrategySpec = {
  ...base,
  universe: { type: "symbols", symbols: ["SPY", "QQQ", "IWM", "DIA", ...FUNDS.slice(2)] },
  parameters: {
    buyBelow: {
      default: 10,
      min: 5,
      max: 25,
      step: 5,
      description: "Buy when the 2-day RSI is under this",
    },
  },
  indicators: {
    rsi2: { type: "rsi", source: "close", period: 2 },
    trend: { type: "sma", source: "close", period: 200 },
    bounce: { type: "sma", source: "close", period: 5 },
  },
  rules: {
    entry: [
      { op: "gt", left: { price: "close" }, right: { ref: "trend" } },
      { op: "lt", left: { ref: "rsi2" }, right: { param: "buyBelow" } },
    ],
    exit: [{ op: "gt", left: { price: "close" }, right: { ref: "bounce" } }],
  },
  stops: { stopLoss: { type: "percent", value: 7 }, timeStop: { maxBars: 7 } },
  sizing: { type: "percentEquity", value: 24, rounding: "whole" },
  portfolio: {
    initialCapital: 10000,
    maxPositions: 4,
    rankBy: { value: { ref: "rsi2" }, order: "asc" },
  },
};

export const AGGRESSIVE_EXAMPLES: AggressiveExample[] = [
  {
    id: "momentum-rotation",
    name: "Ride the strongest sectors",
    tagline:
      "Put the money into the 3 funds that rose most over the last 3 months, and sell each one when it slips below its 50-day average.",
    idea: "Momentum is the tendency of things that have been rising to keep rising for a while. Each evening the rule ranks the sector and index funds by their 3-month return and buys the top ones that are also above their 200-day and 50-day averages, about a third of the pot each. A fund is sold when its price closes below its 50-day average, which frees room for the next-strongest one.",
    risks: [
      "Only 3 holdings at a time, so one bad sector can drop the pot by 10% or more on its own.",
      "Momentum stops working suddenly when the market turns, and the 50-day exit reacts late. Expect drops of 20 to 30% at some point.",
      "It trades every few weeks. In a taxable account each sale is a taxable event, and short-term gains are taxed more than long-term ones.",
    ],
    pace: "Roughly 15 to 30 trades a year",
    terms: ["momentum", "sma", "maxPositions", "maxDrawdown"],
    spec: MOMENTUM,
  },
  {
    id: "new-highs",
    name: "Two big bets on new highs",
    tagline:
      "Buy a fund the day it closes at a new one-year high, half the pot each, and sell after a 10% pullback from its best close.",
    idea: "A new one-year high means buyers pushed the price somewhere it hasn't been in a year, which sometimes starts a long run. The rule holds at most two funds at once, so each winner counts a lot, and a 10% trailing stop sells once a run fades.",
    risks: [
      "Half the pot in one fund: a single gap down can cost 5% of the whole pot overnight.",
      "Most trades lose a little (the stop gets hit); the profit comes from a few long runs. Several losses in a row are normal.",
      "Long stretches in cash when nothing is making new highs, so it can lag the market for months.",
    ],
    pace: "Roughly 5 to 15 trades a year",
    terms: ["highest", "trailingStop", "profitFactor"],
    spec: NEW_HIGHS,
  },
  {
    id: "fast-dips",
    name: "Quick bounce trades",
    tagline:
      "When a fund in an uptrend falls sharply for two days, buy a quarter-pot position and sell on the first bounce, usually within a week.",
    idea: "Very short drops often snap back. The 2-day RSI measures the last two days' moves on a 0 to 100 scale; under 10 means two hard down days. The rule only buys funds above their 200-day average, sells as soon as the price closes back above its 5-day average, and gives up after 7 days or a 7% loss.",
    risks: [
      "Many small trades: costs and slippage matter far more than for a buy-and-hold, and the backtest only assumes 0.05% slippage.",
      "It wins often but the occasional loss is several times bigger than a typical win. A crash that keeps falling hits every position at once.",
      "Mostly in cash, so in a strong rising market it will usually make less than simply holding.",
      "Lots of short-term trades: in a taxable account these are taxed at your income-tax rate.",
    ],
    pace: "Roughly 40 to 80 trades a year",
    terms: ["rsi", "stopLoss", "timeStop", "winRate", "slippage"],
    spec: FAST_DIPS,
  },
];

/** The example's spec, optionally with extra tickers (such as your own stocks) added to its list. */
export function aggressiveSpec(
  id: string,
  opts: { extraSymbols?: readonly string[]; capital?: number } = {},
): StrategySpec {
  const ex = AGGRESSIVE_EXAMPLES.find((e) => e.id === id);
  if (!ex) throw new Error(`Unknown example "${id}".`);
  const spec = JSON.parse(JSON.stringify(ex.spec)) as StrategySpec;
  if (opts.extraSymbols?.length && spec.universe.type === "symbols")
    spec.universe.symbols = [...new Set([...spec.universe.symbols, ...opts.extraSymbols])];
  if (opts.capital) spec.portfolio.initialCapital = opts.capital;
  return spec;
}
