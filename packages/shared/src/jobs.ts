/** Job documents are the only channel between the web app and the worker. */

export const JOB_TYPES = ["echo", "backtest", "refresh-bars"] as const;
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
  snapshotAsOf: string;
  range: { start: string; end: string };
  outOfSampleStart: string;
}

export interface RefreshBarsPayload {
  /** Trading date (America/New_York) the refresh covers, YYYY-MM-DD. */
  tradingDate: string;
}

export interface JobPayloads {
  echo: EchoPayload;
  backtest: BacktestPayload;
  "refresh-bars": RefreshBarsPayload;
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
