import type { Db, ObjectId } from "mongodb";
import type { Job, JobType } from "@strategy-lab/shared";

export const COLLECTIONS = {
  bars: "bars",
  corporateActions: "corporate_actions",
  dataSnapshots: "data_snapshots",
  strategies: "strategies",
  strategyVersions: "strategy_versions",
  jobs: "jobs",
  backtestRuns: "backtest_runs",
  trades: "trades",
} as const;

/** A daily bar. Prices are raw (unadjusted); adjustments are applied on read. */
export interface BarDoc {
  ts: Date;
  meta: { symbol: string };
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  source: string;
  ingestedAt: Date;
}

export interface CorporateActionDoc {
  _id?: ObjectId;
  symbol: string;
  exDate: Date;
  type: "split" | "dividend";
  /** Split ratio, e.g. 4 for a 4-for-1 split. */
  ratio?: number;
  /** Cash dividend per share. */
  amount?: number;
  /** When we learned of it. A run only applies actions known by its snapshot date. */
  knownAt: Date;
}

export type JobDoc<T extends JobType = JobType> = Omit<Job<T>, "_id"> & { _id: ObjectId };

export function jobsCollection(db: Db) {
  return db.collection<JobDoc>(COLLECTIONS.jobs);
}

export function barsCollection(db: Db) {
  return db.collection<BarDoc>(COLLECTIONS.bars);
}
