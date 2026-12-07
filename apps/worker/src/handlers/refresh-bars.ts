import type { JobHandler } from "./types";

/** No-op until a market data provider is chosen for D1. */
export const refreshBars: JobHandler<"refresh-bars"> = async (job, ctx) => {
  await ctx.progress(100, "No market data provider configured yet; nothing to refresh.");
  return { tradingDate: job.payload.tradingDate, symbolsUpdated: 0, skipped: true };
};
