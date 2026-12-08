import { followedNewsSymbols } from "@strategy-lab/db";
import { getJobEnv } from "../env";
import { refreshNews } from "../news/refresh";
import { AlpacaNews, FinnhubNews, SecClient } from "../news/sources";
import type { JobHandler } from "./types";

/**
 * Nightly (everything followed) and on demand (one stock's page): fetch news
 * and filings, then have the local AI read them.
 */
export const refreshNewsHandler: JobHandler<"refresh-news"> = async (job, ctx) => {
  const { env, settings } = await getJobEnv(ctx.db);
  const { sources: on, aiReading, include } = settings.news;
  const symbols = job.payload.symbols?.length
    ? job.payload.symbols.map((s) => s.toUpperCase())
    : await followedNewsSymbols(ctx.db, new Date(), include);
  const alpaca = on.alpaca && env.alpaca;
  const finnhub = on.finnhub && env.finnhubKey;
  const sec = on.sec && env.secUserAgent;
  const report = await refreshNews(ctx.db, {
    symbols,
    ...(job.payload.deep ? { deep: true } : {}),
    ...(job.payload.reanalyze ? { reanalyze: true } : {}),
    ...(alpaca ? { alpaca: new AlpacaNews(alpaca) } : {}),
    ...(finnhub ? { finnhub: new FinnhubNews(finnhub) } : {}),
    ...(sec ? { sec: new SecClient(sec) } : {}),
    ...(aiReading ? {} : { skipAi: true }),
    ...(settings.ai.model ? { model: settings.ai.model } : {}),
    signal: ctx.signal,
    onProgress: (p, m) => ctx.progress(p, m),
  });
  return {
    ...report,
    sources: {
      alpaca: Boolean(alpaca),
      sec: Boolean(sec),
      finnhub: Boolean(finnhub),
    },
    warnings: report.warnings.slice(0, 30),
  };
};
