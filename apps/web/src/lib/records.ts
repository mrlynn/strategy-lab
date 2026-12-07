import "server-only";
import { backtestRunsCollection, type BacktestRunDoc } from "@strategy-lab/db";
import type { ObjectId } from "mongodb";
import { getDb } from "./db";
import { pct } from "./format";

export type RunRecord = Pick<
  BacktestRunDoc,
  | "_id"
  | "strategyId"
  | "strategyVersionId"
  | "metrics"
  | "benchmark"
  | "verdict"
  | "split"
  | "createdAt"
>;

/** Latest finished backtest per strategy (any version). */
export async function latestRunsByStrategy(ids: ObjectId[]): Promise<Map<string, RunRecord>> {
  if (!ids.length) return new Map();
  const runs = await backtestRunsCollection(getDb())
    .find({ strategyId: { $in: ids }, status: "complete" }, { projection: { equity: 0, notes: 0 } })
    .sort({ createdAt: -1 })
    .toArray();
  const out = new Map<string, RunRecord>();
  for (const r of runs) {
    const k = r.strategyId.toHexString();
    if (!out.has(k)) out.set(k, r);
  }
  return out;
}

/** "Test period: 14.2% a year vs 11.0% holding SPY, worst drop -18.0% vs -24.5%." */
export function recordLine(r: RunRecord | undefined): string | undefined {
  const oos = r?.metrics?.outOfSample;
  const b = r?.benchmark?.metrics.outOfSample;
  if (!r || !oos) return undefined;
  return `test period ${pct(oos.cagr)} a year vs ${pct(b?.cagr)} holding ${r.benchmark?.symbol ?? "SPY"}, worst drop ${pct(oos.maxDrawdown)} vs ${pct(b?.maxDrawdown)}`;
}
