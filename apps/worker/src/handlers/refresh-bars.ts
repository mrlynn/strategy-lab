import { getWorkerEnv } from "../env";
import { refreshUniverse } from "../services";
import type { JobHandler } from "./types";

/** Nightly (and on-demand) download of new daily bars, splits and dividends. */
export const refreshBars: JobHandler<"refresh-bars"> = async (job, ctx) => {
  const env = getWorkerEnv();
  if (!env.alpaca) {
    await ctx.progress(100, "Skipped: no Alpaca keys configured yet.");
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
  return {
    tradingDate: job.payload.tradingDate,
    ...report,
    warnings: report.warnings.slice(0, 50),
  };
};
