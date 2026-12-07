/** Job documents are the only channel between the web app and the worker. */

import type { DailyUpdatePayload } from "./daily";

export const JOB_TYPES = [
  "echo",
  "backtest",
  "refresh-bars",
  "add-stocks",
  "daily-update",
] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const JOB_STATUSES = ["queued", "running", "complete", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export interface JobProgress {
  /** 0 to 100. */
  percent: number;
  message?: string;
  updatedAt: Date;
}

export interface EchoPayload {
  steps: number;
  stepMs: number;
  message?: string;
}

export interface BacktestPayload {
  strategyVersionId: string;
  /** ISO time or YYYY-MM-DD (end of that day, UTC). Defaults to when the job runs. */
  snapshotAsOf?: string;
  range: { start: string; end: string };
  /** Defaults to the start of the last 30% of the range. */
  outOfSampleStart?: string;
  /** Override the parameter defaults, e.g. { "fast": 20 }. */
  parameters?: Record<string, number>;
}

export interface RefreshBarsPayload {
  /** Trading date (America/New_York) the refresh covers, YYYY-MM-DD. */
  tradingDate: string;
  /** Defaults to the configured universe. */
  symbols?: string[];
  /** Backfill from this date instead of just the last few days. */
  from?: string;
}

/** Check tickers typed on the My stocks page, then download their history. */
export interface AddStocksPayload {
  symbols: string[];
}

export interface JobPayloads {
  echo: EchoPayload;
  backtest: BacktestPayload;
  "refresh-bars": RefreshBarsPayload;
  "add-stocks": AddStocksPayload;
  "daily-update": DailyUpdatePayload;
}

export interface Job<T extends JobType = JobType> {
  _id: string;
  type: T;
  status: JobStatus;
  payload: JobPayloads[T];
  progress?: JobProgress;
  result?: unknown;
  error?: string;
  attempts: number;
  maxAttempts: number;
  /** Prevents duplicate scheduled jobs, e.g. one refresh per trading date. */
  dedupeKey?: string;
  workerId?: string;
  leaseUntil?: Date;
  createdAt: Date;
  startedAt?: Date;
  finishedAt?: Date;
}
