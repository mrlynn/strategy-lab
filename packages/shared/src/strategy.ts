/** Strategy versions are immutable: every backtest points at exactly one. */

export interface StrategyCosts {
  /** Flat commission per order, in account currency. */
  commission: number;
  /** Slippage applied to the fill price, in basis points. */
  slippageBps: number;
}

export type PositionSizing =
  | { type: "percentEquity"; value: number }
  | { type: "fixedNotional"; value: number }
  | { type: "fixedShares"; value: number };

export interface Strategy {
  _id: string;
  name: string;
  latestVersion: number;
  status: "draft" | "paper" | "archived";
  createdAt: Date;
  updatedAt: Date;
}

export interface StrategyVersion {
  _id: string;
  strategyId: string;
  version: number;
  universe: string[];
  /** JSON rule format is defined in Milestone 1. */
  rules?: { entry: unknown[]; exit: unknown[] };
  /** TypeScript source for strategies the rule builder can't express (S2). */
  source?: string;
  sizing: PositionSizing;
  costs: StrategyCosts;
  /** Hash of the canonical definition, so identical versions are detectable. */
  hash: string;
  createdAt: Date;
}
