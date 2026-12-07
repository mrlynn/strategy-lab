import type { JobDoc } from "@strategy-lab/db";
import type { JobStatus, JobType } from "@strategy-lab/shared";

/** JSON-safe view of a job for client components. */
export interface JobView {
  id: string;
  type: JobType;
  status: JobStatus;
  percent: number;
  message: string | null;
  attempts: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  /** For finished backtest jobs: the run they produced. */
  runId: string | null;
}

export function toJobView(job: JobDoc): JobView {
  return {
    id: job._id.toHexString(),
    type: job.type,
    status: job.status,
    percent: job.progress?.percent ?? 0,
    message: job.progress?.message ?? null,
    attempts: job.attempts,
    error: job.error ?? null,
    createdAt: job.createdAt.toISOString(),
    finishedAt: job.finishedAt?.toISOString() ?? null,
    runId:
      job.result && typeof job.result === "object" && "runId" in job.result
        ? String((job.result as { runId: unknown }).runId)
        : null,
  };
}
