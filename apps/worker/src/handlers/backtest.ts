import { getAppSettings } from "@strategy-lab/db";
import { runStoredBacktest } from "../services";
import type { JobHandler } from "./types";

/** Runs a stored strategy version and saves the run and its trades. */
export const backtest: JobHandler<"backtest"> = async (job, ctx) => {
  const payload = { ...job.payload };
  // No test period picked: keep back the share chosen in Settings (30% unless changed).
  // The run records the exact date it used, so it stays reproducible.
  if (!payload.outOfSampleStart && payload.testShare == null) {
    payload.testShare = (await getAppSettings(ctx.db)).testing.testPercent / 100;
  }
  const { runId, result } = await runStoredBacktest(ctx.db, payload, {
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
