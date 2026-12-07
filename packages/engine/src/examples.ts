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

export const EXAMPLES = {
  "sma-cross": { name: "20/50-day moving average crossover on SPY", spec: SMA_CROSS_EXAMPLE },
  "golden-cross": {
    name: "Golden cross with 10% trailing stop on ETFs",
    spec: GOLDEN_CROSS_EXAMPLE,
  },
} as const;
