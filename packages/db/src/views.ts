import { ObjectId, type Db } from "mongodb";
import {
  backtestRunsCollection,
  barsCollection,
  jobsCollection,
  strategiesCollection,
  strategyVersionsCollection,
  tradesCollection,
  type BacktestRunDoc,
  type JobDoc,
  type StrategyDoc,
  type StrategyVersionDoc,
  type TradeDoc,
} from "./collections";
import { tsToDate } from "./market-data";

/** Read-side queries for the web app's pages. */

const oid = (id: ObjectId | string) => (typeof id === "string" ? new ObjectId(id) : id);
export const isObjectId = (id: string) => ObjectId.isValid(id) && /^[a-f\d]{24}$/i.test(id);

export async function listStrategies(db: Db): Promise<StrategyDoc[]> {
  return strategiesCollection(db).find({}).sort({ updatedAt: -1 }).toArray();
}

export async function getStrategy(db: Db, id: ObjectId | string): Promise<StrategyDoc | null> {
  return strategiesCollection(db).findOne({ _id: oid(id) });
}

export async function listStrategyVersions(
  db: Db,
  strategyId: ObjectId | string,
): Promise<StrategyVersionDoc[]> {
  return strategyVersionsCollection(db)
    .find({ strategyId: oid(strategyId) })
    .sort({ version: -1 })
    .toArray();
}

export async function getLatestVersion(
  db: Db,
  strategyId: ObjectId | string,
): Promise<StrategyVersionDoc | null> {
  return strategyVersionsCollection(db).findOne(
    { strategyId: oid(strategyId) },
    { sort: { version: -1 } },
  );
}

/** A run without its daily equity curve, for lists. */
export type RunSummaryDoc = Omit<BacktestRunDoc, "equity" | "notes">;

export async function listRuns(
  db: Db,
  opts: { strategyId?: ObjectId | string; limit?: number } = {},
): Promise<RunSummaryDoc[]> {
  return backtestRunsCollection(db)
    .find(opts.strategyId ? { strategyId: oid(opts.strategyId) } : {}, {
      projection: { equity: 0, notes: 0 },
    })
    .sort({ createdAt: -1 })
    .limit(opts.limit ?? 100)
    .toArray();
}

export async function getRun(db: Db, id: ObjectId | string): Promise<BacktestRunDoc | null> {
  return backtestRunsCollection(db).findOne({ _id: oid(id) });
}

export async function listTrades(db: Db, runId: ObjectId | string): Promise<TradeDoc[]> {
  return tradesCollection(db)
    .find({ runId: oid(runId) })
    .sort({ "entry.date": 1, symbol: 1 })
    .toArray();
}

/** Backtest jobs that haven't produced a run yet (queued, running or failed recently). */
export async function listPendingBacktests(db: Db, limit = 20): Promise<JobDoc<"backtest">[]> {
  return jobsCollection(db)
    .find({
      type: "backtest",
      $or: [
        { status: { $in: ["queued", "running"] } },
        { status: "failed", finishedAt: { $gte: new Date(Date.now() - 86_400_000) } },
      ],
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray() as Promise<JobDoc<"backtest">[]>;
}

export interface DataCoverage {
  symbol: string;
  first: string;
  last: string;
  bars: number;
}

/** First and last stored day per symbol. */
export async function dataCoverage(db: Db, symbols?: readonly string[]): Promise<DataCoverage[]> {
  const rows = await barsCollection(db)
    .aggregate<{ _id: string; first: Date; last: Date; n: number }>([
      ...(symbols ? [{ $match: { "meta.symbol": { $in: [...symbols] } } }] : []),
      {
        $group: {
          _id: "$meta.symbol",
          first: { $min: "$ts" },
          last: { $max: "$ts" },
          n: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray();
  return rows.map((r) => ({
    symbol: r._id,
    first: tsToDate(r.first),
    last: tsToDate(r.last),
    bars: r.n,
  }));
}

/**
 * A run's number in the lab book: 1 for the first backtest ever run, counting
 * up. Runs are never deleted, and ObjectIds grow with time, so the number a run
 * gets is the number it keeps.
 */
export async function runNumber(db: Db, id: ObjectId | string): Promise<number> {
  return backtestRunsCollection(db).countDocuments({ _id: { $lte: oid(id) } });
}
