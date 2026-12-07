import type {
  JobDoc,
  RunSummaryDoc,
  StrategyDoc,
  StrategyVersionDoc,
  TradeDoc,
} from "@strategy-lab/db";
import type {
  BacktestPayload,
  PeriodMetrics,
  StrategySpec,
  TradeRecord,
  Verdict,
} from "@strategy-lab/shared";

/** JSON-safe shapes passed from server components to client components. */

export interface StrategyListItem {
  id: string;
  name: string;
  description: string;
  latestVersion: number;
  updatedAt: string;
}

export function toStrategyItem(s: StrategyDoc): StrategyListItem {
  return {
    id: s._id.toHexString(),
    name: s.name,
    description: s.description ?? "",
    latestVersion: s.latestVersion,
    updatedAt: s.updatedAt.toISOString(),
  };
}

export interface VersionItem {
  id: string;
  version: number;
  createdAt: string;
  changeNote: string;
  spec: StrategySpec;
}

export function toVersionItem(v: StrategyVersionDoc): VersionItem {
  return {
    id: v._id.toHexString(),
    version: v.version,
    createdAt: v.createdAt.toISOString(),
    changeNote: v.changeNote ?? "",
    spec: v.spec,
  };
}

export interface RunListItem {
  id: string;
  strategyId: string;
  strategyName: string;
  strategyVersion: number;
  range: { start: string; end: string };
  outOfSampleStart: string;
  createdAt: string;
  verdict: Verdict | null;
  metrics: PeriodMetrics | null;
  benchmark: { symbol: string; metrics: PeriodMetrics } | null;
}

export function toRunItem(r: RunSummaryDoc, names: Map<string, string>): RunListItem {
  const sid = r.strategyId.toHexString();
  return {
    id: r._id.toHexString(),
    strategyId: sid,
    strategyName: names.get(sid) ?? "(deleted strategy)",
    strategyVersion: r.strategyVersion,
    range: r.range,
    outOfSampleStart: r.split.outOfSampleStart,
    createdAt: r.createdAt.toISOString(),
    verdict: r.verdict ?? null,
    metrics: r.metrics ?? null,
    benchmark: r.benchmark ?? null,
  };
}

export interface PendingRunItem {
  jobId: string;
  status: JobDoc["status"];
  percent: number;
  message: string;
  error: string;
  createdAt: string;
  range: BacktestPayload["range"];
  strategyVersionId: string;
}

export function toPendingItem(j: JobDoc<"backtest">): PendingRunItem {
  return {
    jobId: j._id.toHexString(),
    status: j.status,
    percent: j.progress?.percent ?? 0,
    message: j.progress?.message ?? "",
    error: j.error ?? "",
    createdAt: j.createdAt.toISOString(),
    range: j.payload.range,
    strategyVersionId: j.payload.strategyVersionId,
  };
}

export type TradeItem = TradeRecord & { id: string };

export function toTradeItem(t: TradeDoc, i: number): TradeItem {
  const { _id, runId: _r, ...rest } = t;
  void _r;
  return { ...rest, id: _id?.toHexString() ?? String(i) };
}
