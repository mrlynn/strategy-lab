import type { Db } from "mongodb";
import type { JobDoc } from "@strategy-lab/db";
import type { JobType } from "@strategy-lab/shared";

export interface JobContext {
  db: Db;
  workerId: string;
  /** Report progress; writes are throttled to about one per second. */
  progress(percent: number, message?: string): Promise<void>;
  /** Aborted when the worker shuts down or loses the job's lease. */
  signal: AbortSignal;
}

export type JobHandler<T extends JobType = JobType> = (
  job: JobDoc<T>,
  ctx: JobContext,
) => Promise<unknown>;
