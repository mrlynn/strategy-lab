import { ObjectId, type Db } from "mongodb";
import type { BacktestResult } from "@strategy-lab/shared";
import {
  backtestRunsCollection,
  tradesCollection,
  type BacktestRunDoc,
  type StrategyVersionDoc,
} from "./collections";

/** Store a finished backtest: the run document plus one document per trade. */
export async function saveBacktestRun(
  db: Db,
  version: StrategyVersionDoc,
  result: BacktestResult,
  opts: { snapshotAsOf: Date; jobId?: ObjectId; now?: Date },
): Promise<ObjectId> {
  const now = opts.now ?? new Date();
  const run: BacktestRunDoc = {
    _id: new ObjectId(),
    strategyId: version.strategyId,
    strategyVersionId: version._id,
    strategyVersion: version.version,
    contentHash: version.contentHash,
    engineVersion: result.engineVersion,
    snapshotAsOf: opts.snapshotAsOf.toISOString(),
    range: result.range,
    split: { outOfSampleStart: result.outOfSampleStart },
    status: "complete",
    ...(opts.jobId ? { jobId: opts.jobId } : {}),
    metrics: result.metrics,
    benchmark: result.benchmark,
    verdict: result.verdict,
    firstTradableDate: result.firstTradableDate,
    equity: result.equity,
    notes: result.notes,
    createdAt: now,
    finishedAt: now,
  };
  await backtestRunsCollection(db).insertOne(run);
  if (result.trades.length) {
    await tradesCollection(db).insertMany(result.trades.map((t) => ({ ...t, runId: run._id })));
  }
  return run._id;
}
