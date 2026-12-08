/**
 * Daily signals ("Today" page) and play-money pots (paper trading).
 * The lab reports what the rules you picked say. It never recommends trades.
 */
import type { CopyTradeSettings } from "./politicians";
import type { EquityPoint, ExitReason, HeldPosition, NextOrder, Verdict } from "./runs";

export type SignalAction = "buy" | "sell" | "hold" | "wait";

/** What one rule says about one ticker after the last close. */
export interface SignalRow {
  symbol: string;
  action: SignalAction;
  /** A few words, e.g. "Buy at the next open". */
  headline: string;
  /** One or two plain-English sentences on why. */
  why: string;
  lastDate?: string;
  lastClose?: number;
  /** For "hold": the price at which a stop would sell. */
  stopLevel?: number;
  /** Marked as a long-term holding on My stocks: shown for information only. */
  longTerm?: boolean;
}

/** How much the rule has earned trust: its test-period result against just holding. */
export interface RuleTrust {
  level: Verdict["level"];
  headline: string;
  benchmark: string;
  testStart: string;
  testCagr: number | null;
  benchTestCagr: number | null;
  testMaxDrawdown: number | null;
  benchTestMaxDrawdown: number | null;
  testTrades: number;
  totalTrades: number;
}

/** A strategy you chose to see on the Today page. */
export interface Follow {
  _id: string;
  strategyId: string;
  /** Pinned to one version, so the signal always comes from rules you tested. */
  strategyVersionId: string;
  strategyVersion: number;
  name: string;
  createdAt: Date;
}

/** One day's reading of one followed strategy. */
export interface DailySignals {
  _id: string;
  followId: string;
  strategyId: string;
  strategyVersionId: string;
  strategyVersion: number;
  name: string;
  asOf: string;
  computedAt: Date;
  trust: RuleTrust;
  rows: SignalRow[];
  error?: string;
}

/** One strategy's share of a pot. */
export interface PotSleeve {
  strategyId: string;
  strategyVersionId: string;
  strategyVersion: number;
  name: string;
  /** Percent of the pot, sleeves add up to 100. */
  weight: number;
  /** Example id when it came from the aggressive examples. */
  exampleId?: string;
  /** Set when this share copies politicians' disclosed trades instead of running a strategy. */
  copy?: CopyTradeSettings;
}

export interface PotPosition extends HeldPosition {
  sleeve: string;
}

export interface PotOrder extends NextOrder {
  sleeve: string;
}

export interface PotTrade {
  sleeve: string;
  symbol: string;
  entryDate: string;
  entryPrice: number;
  exitDate: string;
  exitPrice: number;
  reason: ExitReason;
  pnl: number;
  pnlPct: number;
}

export interface PotSnapshot {
  /** Last close included. */
  asOf: string;
  computedAt: Date;
  /** First trading day the pot traded on (first fills happen the day after its first close). */
  firstDay: string | null;
  value: number;
  cash: number;
  /** Same money put into SPY on the first day and held. */
  benchmarkValue: number;
  totalReturn: number;
  benchmarkReturn: number;
  maxDrawdown: number;
  benchmarkMaxDrawdown: number;
  costsPaid: number;
  tradeCount: number;
  positions: PotPosition[];
  orders: PotOrder[];
  recentTrades: PotTrade[];
  curve: Pick<EquityPoint, "date" | "equity" | "benchmark">[];
  sleeves: { name: string; value: number; start: number }[];
  notes: string[];
}

export interface Pot {
  _id: string;
  name: string;
  amount: number;
  /** Trading date (New York) the pot started: its first decisions use this day's close. */
  startDate: string;
  sleeves: PotSleeve[];
  status: "active" | "stopped";
  createdAt: Date;
  stoppedAt?: Date;
  latest?: PotSnapshot;
  error?: string;
}

/** Recompute Today signals and pots. Queued after each nightly refresh and on demand. */
export interface DailyUpdatePayload {
  tradingDate?: string;
  /** Only these follows / pots; default all. */
  followIds?: string[];
  potIds?: string[];
}
