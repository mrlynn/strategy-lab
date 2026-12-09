import { enqueueJob } from "@strategy-lab/db";
import { getJobEnv } from "../env";
import { refreshUniverse } from "../services";
import type { JobHandler } from "./types";

/** The Monday of the week a date falls in, YYYY-MM-DD. */
export function weekOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * Nightly (and on-demand) download of new daily bars, splits and dividends.
 * A scheduled refresh then queues the daily update (Today page and pots).
 */
export const refreshBars: JobHandler<"refresh-bars"> = async (job, ctx) => {
  const { env, settings } = await getJobEnv(ctx.db);
  const queueDaily = async () => {
    if (job.payload.symbols?.length || job.payload.from) return;
    await enqueueJob(
      ctx.db,
      "daily-update",
      { tradingDate: job.payload.tradingDate },
      { dedupeKey: `daily-update:${job.payload.tradingDate}` },
    );
    // The screener's numbers (and S&P 500 prices, once switched on), then a weekly ticker list.
    await enqueueJob(
      ctx.db,
      "refresh-screener",
      { tradingDate: job.payload.tradingDate },
      { dedupeKey: `refresh-screener:${job.payload.tradingDate}`, maxAttempts: 2 },
    );
    // New congressional trade reports (they're filed on weekdays; once a day is plenty).
    const pol = settings.politicians;
    if (pol.nightly && (pol.house || pol.senate))
      await enqueueJob(
        ctx.db,
        "refresh-politicians",
        {},
        { dedupeKey: `refresh-politicians:${job.payload.tradingDate}`, maxAttempts: 2 },
      );
    // The market hub: index levels, yields, oil, Bitcoin, market headlines, earnings dates.
    await enqueueJob(
      ctx.db,
      "refresh-market",
      { tradingDate: job.payload.tradingDate },
      { dedupeKey: `refresh-market:${job.payload.tradingDate}`, maxAttempts: 2 },
    );
    // News and filings for everything you follow, read by the local AI.
    if (settings.news.nightly)
      await enqueueJob(
        ctx.db,
        "refresh-news",
        {},
        { dedupeKey: `refresh-news:${job.payload.tradingDate}`, maxAttempts: 2 },
      );
    await enqueueJob(
      ctx.db,
      "refresh-symbols",
      {},
      { dedupeKey: `refresh-symbols:${weekOf(job.payload.tradingDate)}`, maxAttempts: 2 },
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
