import type { StrategySpec } from "@strategy-lab/shared";

/** ETFs with daily data on the free Alpaca plan since 2016. */
export const DEFAULT_ETF_UNIVERSE = [
  "SPY", // S&P 500: the 500 largest US companies
  "QQQ", // Nasdaq 100: large tech-heavy companies
  "IWM", // Russell 2000: small US companies
  "DIA", // Dow Jones: 30 large US companies
  "XLK", // Technology
  "XLF", // Financials
  "XLE", // Energy
  "XLV", // Health care
  "XLI", // Industrials
  "XLP", // Consumer staples
  "XLY", // Consumer discretionary
  "XLU", // Utilities
  "XLB", // Materials
] as const;

/**
 * The Milestone 1 check: one symbol, one moving average crossover, no stops,
 * whole account in each trade. Every trade can be reproduced in a spreadsheet
 * from the daily trace CSV.
 *
 * Idea: when the 20-day average climbs above the 50-day average, the short-term
 * trend has turned up, so buy. When it drops back below, sell.
 */
export const SMA_CROSS_EXAMPLE: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY"] },
  parameters: {
    fast: {
      default: 20,
      min: 5,
      max: 100,
      step: 5,
      integer: true,
      description: "Days in the short average",
    },
    slow: {
      default: 50,
      min: 20,
      max: 300,
      step: 10,
      integer: true,
      description: "Days in the long average",
    },
  },
  indicators: {
    smaFast: { type: "sma", source: "close", period: { param: "fast" } },
    smaSlow: { type: "sma", source: "close", period: { param: "slow" } },
  },
  rules: {
    entry: [{ op: "crossesAbove", left: { ref: "smaFast" }, right: { ref: "smaSlow" } }],
    exit: [{ op: "crossesBelow", left: { ref: "smaFast" }, right: { ref: "smaSlow" } }],
  },
  sizing: { type: "percentEquity", value: 95, rounding: "whole" },
  portfolio: { initialCapital: 100000, maxPositions: 1 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

/** Spec section 11: golden cross across the ETF universe with a 10% trailing stop. */
export const GOLDEN_CROSS_EXAMPLE: StrategySpec = {
  schemaVersion: 1,
  universe: {
    type: "symbols",
    symbols: ["SPY", "QQQ", "IWM", "DIA", "XLK", "XLF", "XLE", "XLV", "XLI", "XLP"],
  },
  parameters: {
    fast: { default: 50, min: 10, max: 100, step: 10, integer: true },
    slow: { default: 200, min: 100, max: 300, step: 25, integer: true },
    trailPct: { default: 10, min: 5, max: 20, step: 1 },
  },
  indicators: {
    smaFast: { type: "sma", source: "close", period: { param: "fast" } },
    smaSlow: { type: "sma", source: "close", period: { param: "slow" } },
  },
  rules: {
    entry: [{ op: "crossesAbove", left: { ref: "smaFast" }, right: { ref: "smaSlow" } }],
    exit: [],
  },
  stops: {
    trailingStop: { type: "percent", value: { param: "trailPct" }, anchor: "highestClose" },
  },
  sizing: { type: "percentEquity", value: 10, rounding: "whole" },
  portfolio: { initialCapital: 100000, maxPositions: 10 },
  costs: { commission: { perTrade: 0 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

/**
 * Trend filter: own SPY while its price is above its 200-day average, sit in
 * cash otherwise. The simplest useful rule there is.
 */
export const TREND_FILTER_EXAMPLE: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY"] },
  parameters: {
    trend: {
      default: 200,
      min: 50,
      max: 300,
      step: 25,
      integer: true,
      description: "Days in the trend average",
    },
  },
  indicators: {
    trendAvg: { type: "sma", source: "close", period: { param: "trend" } },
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

/**
 * Dip buying: in an uptrend, buy after a sharp few-day drop and sell on the
 * bounce, or after two weeks, or if it keeps falling 8%.
 */
export const DIP_BUY_EXAMPLE: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY", "QQQ", "IWM", "DIA"] },
  parameters: {
    rsiDays: {
      default: 5,
      min: 2,
      max: 14,
      step: 1,
      integer: true,
      description: "Days in the RSI",
    },
    buyBelow: { default: 30, min: 10, max: 40, step: 5, description: "Buy when RSI is under this" },
    sellAbove: {
      default: 60,
      min: 50,
      max: 80,
      step: 5,
      description: "Sell when RSI is over this",
    },
  },
  indicators: {
    rsi: { type: "rsi", source: "close", period: { param: "rsiDays" } },
    trendAvg: { type: "sma", source: "close", period: 200 },
  },
  rules: {
    entry: [
      { op: "gt", left: { price: "close" }, right: { ref: "trendAvg" } },
      { op: "lt", left: { ref: "rsi" }, right: { param: "buyBelow" } },
    ],
    exit: [{ op: "gt", left: { ref: "rsi" }, right: { param: "sellAbove" } }],
  },
  stops: {
    stopLoss: { type: "percent", value: 8 },
    timeStop: { maxBars: 10 },
  },
  sizing: { type: "percentEquity", value: 24, rounding: "whole" },
  portfolio: { initialCapital: 100000, maxPositions: 4 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

/**
 * Breakout: buy a sector fund when it closes at a new 50-day high, sell when it
 * closes below its 20-day low.
 */
export const BREAKOUT_EXAMPLE: StrategySpec = {
  schemaVersion: 1,
  universe: {
    type: "symbols",
    symbols: ["XLK", "XLF", "XLE", "XLV", "XLI", "XLP", "XLY", "XLU", "XLB"],
  },
  parameters: {
    highDays: {
      default: 50,
      min: 20,
      max: 100,
      step: 10,
      integer: true,
      description: "Breakout lookback",
    },
    lowDays: {
      default: 20,
      min: 10,
      max: 50,
      step: 5,
      integer: true,
      description: "Exit lookback",
    },
  },
  indicators: {
    recentHigh: { type: "highest", source: "high", period: { param: "highDays" } },
    recentLow: { type: "lowest", source: "low", period: { param: "lowDays" } },
  },
  rules: {
    entry: [{ op: "gt", left: { price: "close" }, right: { ref: "recentHigh", offset: 1 } }],
    exit: [{ op: "lt", left: { price: "close" }, right: { ref: "recentLow", offset: 1 } }],
  },
  sizing: { type: "percentEquity", value: 19, rounding: "whole" },
  portfolio: { initialCapital: 100000, maxPositions: 5 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

export interface LearningExample {
  id: string;
  name: string;
  /** One-line summary for cards. */
  tagline: string;
  /** The idea behind it, in plain English. */
  idea: string;
  /** What to look at in the results, and what usually happens. */
  watchFor: string;
  /** Glossary keys worth reading first. */
  terms: string[];
  spec: StrategySpec;
}

/** Ready-made strategies for learning, simplest first. */
export const LEARNING_EXAMPLES: LearningExample[] = [
  {
    id: "trend-filter",
    name: "Trend filter on SPY",
    tagline: "Own the market while it's above its 200-day average; hold cash when it isn't.",
    idea: "Big market crashes tend to happen after prices have already slipped below their long-term average. This rule steps aside when that happens and steps back in when the price recovers. It's one ticker and one line, so it's the easiest strategy to follow day by day.",
    watchFor:
      "Compare the worst drop (max drawdown) with just holding SPY: that's the whole point of this rule. Expect it to make a bit less than SPY in calm years, and to get whipsawed (many small losing trades) when the price hovers around the average.",
    terms: ["sma", "benchmark", "maxDrawdown"],
    spec: TREND_FILTER_EXAMPLE,
  },
  {
    id: "sma-cross",
    name: "20/50-day moving average crossover on SPY",
    tagline:
      "Buy when the short-term average crosses above the long-term one; sell when it crosses back.",
    idea: "When the average of the last 20 days rises above the average of the last 50, prices have recently been climbing faster than before: a short-term uptrend. This was the strategy used to hand-check the engine, so every trade can be followed in a spreadsheet.",
    watchFor:
      "Look at the trade list: crossovers come late, so each buy is after the move has started and each sale after it has turned. Count how many trades were small losses. That's the cost of waiting for confirmation.",
    terms: ["crossover", "sma", "winRate"],
    spec: SMA_CROSS_EXAMPLE,
  },
  {
    id: "golden-cross",
    name: "Golden cross with a 10% trailing stop",
    tagline: "The classic 50/200-day crossover across 10 ETFs, selling after any 10% pullback.",
    idea: "The golden cross is the best-known trend signal. It runs on ten ETFs at once, each getting 10% of the account. Instead of a sell rule, a trailing stop follows the price up and sells after a 10% drop from the best close since buying.",
    watchFor:
      "Watch exposure (how much of the time money is invested) and the in-sample versus out-of-sample comparison. Slow signals produce few trades, so check the trade count before trusting anything.",
    terms: ["goldenCross", "trailingStop", "exposure", "tradeCount"],
    spec: GOLDEN_CROSS_EXAMPLE,
  },
  {
    id: "dip-buy",
    name: "Buy the dip in an uptrend",
    tagline:
      "When an index fund is in an uptrend but just fell sharply for a few days, buy and wait for the bounce.",
    idea: "Prices that drop hard for a few days often bounce back, especially when the longer trend is up. RSI scores recent ups versus downs from 0 to 100; under 30 means the last few days were mostly down. The rule sells when RSI recovers above 60, after 10 trading days, or if the price falls 8% below what was paid.",
    watchFor:
      "This style usually wins often (high win rate) with small gains, and the occasional stop loss hurts. Compare the average win with the average loss, and look at how many sales came from each reason.",
    terms: ["rsi", "stopLoss", "timeStop", "winRate", "avgLoss"],
    spec: DIP_BUY_EXAMPLE,
  },
  {
    id: "breakout",
    name: "Sector breakout",
    tagline:
      "Buy a sector fund when it closes at a new 50-day high; sell when it closes below its 20-day low.",
    idea: "A close above the highest price of the last 50 days is a breakout: buyers pushed the price somewhere it hasn't been in a while, which sometimes starts a longer move. The rule compares with yesterday's 50-day high (offset 1), because today's high is part of today's 50-day high.",
    watchFor:
      "Breakout strategies typically lose on most trades and make their money on a few big runs. Check the profit factor and whether a handful of trades produced most of the profit.",
    terms: ["highest", "offset", "profitFactor"],
    spec: BREAKOUT_EXAMPLE,
  },
];

export const EXAMPLES = {
  "sma-cross": { name: "20/50-day moving average crossover on SPY", spec: SMA_CROSS_EXAMPLE },
  "golden-cross": {
    name: "Golden cross with 10% trailing stop on ETFs",
    spec: GOLDEN_CROSS_EXAMPLE,
  },
  "trend-filter": { name: "Trend filter on SPY", spec: TREND_FILTER_EXAMPLE },
  "dip-buy": { name: "Buy the dip in an uptrend", spec: DIP_BUY_EXAMPLE },
  breakout: { name: "Sector breakout", spec: BREAKOUT_EXAMPLE },
} as const;
