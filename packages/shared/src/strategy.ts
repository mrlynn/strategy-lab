import type { StrategySpec } from "./strategy-spec";

/** One document per idea. Name, description and tags never create a version. */
export interface Strategy {
  _id: string;
  name: string;
  description?: string;
  tags?: string[];
  latestVersion: number;
  status: "draft" | "paper" | "archived";
  createdAt: Date;
  updatedAt: Date;
}

/** Strategy versions are immutable: every backtest points at exactly one. */
export interface StrategyVersion {
  _id: string;
  strategyId: string;
  version: number;
  parentVersion: number | null;
  schemaVersion: 1;
  /** "sha256:<hex>" of the canonical spec. Same hash means same rules. */
  contentHash: string;
  changeNote?: string;
  /** Bars of history the rules need before they can give a signal. */
  maxLookback: number;
  spec: StrategySpec;
  createdAt: Date;
}
