import { runStoredBacktest } from "../services";
import type { JobHandler } from "./types";

/** Runs a stored strategy version and saves the run and its trades. */
export const backtest: JobHandler<"backtest"> = async (job, ctx) => {
  const { runId, result } = await runStoredBacktest(ctx.db, job.payload, {
    jobId: job._id,
    onProgress: (p, m) => ctx.progress(p, m),
  });
  return {
    runId: runId.toHexString(),
    verdict: result.verdict.headline,
    trades: result.trades.length,
    range: result.range,
    outOfSampleStart: result.outOfSampleStart,
  };
};
