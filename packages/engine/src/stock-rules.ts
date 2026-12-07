import type { StrategySpec } from "@strategy-lab/shared";
import { DIP_BUY_EXAMPLE, TREND_FILTER_EXAMPLE } from "./examples";

/**
 * Ready-made rules to try on one stock you own, each compared with simply
 * holding that stock. They're the questions a holder usually asks: should I
 * have sold on a big drop, stepped aside in downtrends, or bought dips?
 */
export interface StockRule {
  id: string;
  /** Short name; the strategy is saved as "<name> on <TICKER>". */
  name: string;
  tagline: string;
  idea: string;
  watchFor: string;
  terms: string[];
  spec(symbol: string): StrategySpec;
}

/** One stock, nearly all the money in it, judged against holding that same stock. */
export function forSingleStock(base: StrategySpec, symbol: string): StrategySpec {
  return {
    ...(JSON.parse(JSON.stringify(base)) as StrategySpec),
    universe: { type: "symbols", symbols: [symbol] },
    sizing: { type: "percentEquity", value: 95, rounding: "whole" },
    portfolio: { ...base.portfolio, maxPositions: 1 },
    benchmark: symbol,
  };
}

const TRAILING_STOP_BASE: StrategySpec = {
  schemaVersion: 1,
  universe: { type: "symbols", symbols: ["SPY"] },
  parameters: {
    trailPct: {
      default: 15,
      min: 5,
      max: 40,
      step: 5,
      description: "Sell after the price falls this % from its best close",
    },
    reentry: {
      default: 50,
      min: 20,
      max: 200,
      step: 10,
      integer: true,
      description: "Buy back when the price climbs above this many days' average",
    },
  },
  indicators: {
    avg: { type: "sma", source: "close", period: { param: "reentry" } },
  },
  rules: {
    entry: [{ op: "crossesAbove", left: { price: "close" }, right: { ref: "avg" } }],
    exit: [],
  },
  stops: {
    trailingStop: { type: "percent", value: { param: "trailPct" }, anchor: "highestClose" },
  },
  sizing: { type: "percentEquity", value: 95, rounding: "whole" },
  portfolio: { initialCapital: 100000, maxPositions: 1 },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  execution: { fillAt: "nextOpen", stopTrigger: "close" },
  benchmark: "SPY",
};

export const STOCK_RULES: StockRule[] = [
  {
    id: "trailing-stop",
    name: "Sell after a 15% drop",
    tagline:
      "Hold it, but sell if it falls 15% from its best close. Buy back once it climbs above its 50-day average.",
    idea: "A trailing stop is the most common 'protect my gains' rule: it follows the price up and sells after a set drop from the highest close since buying. On its own it never buys back, so this version re-enters when the price crosses back above its 50-day average, a sign the slide has ended. It waits for that first crossing before the first buy, so it can start a little late.",
    watchFor:
      "Compare the worst drop (max drawdown) with just holding. The usual trade-off: smaller crashes, but some sales right before a rebound, which you then buy back higher. Count the stop sales in the trade list and see how many were followed by a quick recovery.",
    terms: ["trailingStop", "maxDrawdown", "benchmark"],
    spec: (s) => forSingleStock(TRAILING_STOP_BASE, s),
  },
  {
    id: "trend-filter",
    name: "Hold only in uptrends",
    tagline: "Own it while its price is above its 200-day average; hold cash when it's below.",
    idea: "Long, deep slides in a stock usually happen after its price has already dropped below its long-term average. This rule steps aside when that happens and steps back in when the price recovers. It's the simplest trend rule there is.",
    watchFor:
      "Look at max drawdown and at how many small losing trades it takes when the price hovers around the average (whipsaw). Single stocks cross their averages more often than index funds, so expect more trades than on SPY.",
    terms: ["sma", "maxDrawdown", "exposure"],
    spec: (s) => forSingleStock(TREND_FILTER_EXAMPLE, s),
  },
  {
    id: "dip-buy",
    name: "Buy dips in an uptrend",
    tagline:
      "When it's above its 200-day average but just fell hard for a few days, buy and sell on the bounce.",
    idea: "Sharp few-day drops often bounce back when the longer trend is up. RSI scores recent ups versus downs from 0 to 100; under 30 means the last few days were mostly down. It sells when RSI recovers above 60, after 10 trading days, or if the price falls 8% below what was paid. This is a trading rule, not a holding rule, so it's in cash most of the time.",
    watchFor:
      "Exposure will be low, so compare its CAGR with how little time the money was actually invested. Check the win rate against the size of the average loss.",
    terms: ["rsi", "winRate", "avgLoss", "exposure"],
    spec: (s) => forSingleStock(DIP_BUY_EXAMPLE, s),
  },
];
