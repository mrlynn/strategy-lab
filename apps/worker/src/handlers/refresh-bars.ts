import { enqueueJob } from "@strategy-lab/db";
import { getWorkerEnv } from "../env";
import { refreshUniverse } from "../services";
import type { JobHandler } from "./types";

/**
 * Nightly (and on-demand) download of new daily bars, splits and dividends.
 * A scheduled refresh then queues the daily update (Today page and pots).
 */
export const refreshBars: JobHandler<"refresh-bars"> = async (job, ctx) => {
  const env = getWorkerEnv();
  const queueDaily = async () => {
    if (job.payload.symbols?.length || job.payload.from) return;
    await enqueueJob(
      ctx.db,
      "daily-update",
      { tradingDate: job.payload.tradingDate },
      { dedupeKey: `daily-update:${job.payload.tradingDate}` },
    );
  };
  if (!env.alpaca) {
    await ctx.progress(100, "Skipped: no Alpaca keys configured yet.");
    await queueDaily();
    return {
      tradingDate: job.payload.tradingDate,
      skipped: true,
      reason: "No Alpaca keys configured.",
    };
  }
  const report = await refreshUniverse(ctx.db, env, {
    ...(job.payload.symbols ? { symbols: job.payload.symbols } : {}),
    ...(job.payload.from ? { from: job.payload.from } : {}),
    to: job.payload.tradingDate,
    onProgress: (p, m) => ctx.progress(p, m),
  });
  await queueDaily();
  return {
    tradingDate: job.payload.tradingDate,
    ...report,
    warnings: report.warnings.slice(0, 50),
  };
};
