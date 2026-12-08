import { followedNewsSymbols } from "@strategy-lab/db";
import { getWorkerEnv } from "../env";
import { refreshNews } from "../news/refresh";
import { AlpacaNews, FinnhubNews, SecClient } from "../news/sources";
import type { JobHandler } from "./types";

/**
 * Nightly (everything followed) and on demand (one stock's page): fetch news
 * and filings, then have the local AI read them.
 */
export const refreshNewsHandler: JobHandler<"refresh-news"> = async (job, ctx) => {
  const env = getWorkerEnv();
  const symbols = job.payload.symbols?.length
    ? job.payload.symbols.map((s) => s.toUpperCase())
    : await followedNewsSymbols(ctx.db);
  const report = await refreshNews(ctx.db, {
    symbols,
    ...(job.payload.deep ? { deep: true } : {}),
    ...(job.payload.reanalyze ? { reanalyze: true } : {}),
    ...(env.alpaca ? { alpaca: new AlpacaNews(env.alpaca) } : {}),
    ...(env.finnhubKey ? { finnhub: new FinnhubNews(env.finnhubKey) } : {}),
    ...(env.secUserAgent ? { sec: new SecClient(env.secUserAgent) } : {}),
    signal: ctx.signal,
    onProgress: (p, m) => ctx.progress(p, m),
  });
  return {
    ...report,
    sources: {
      alpaca: Boolean(env.alpaca),
      sec: Boolean(env.secUserAgent),
      finnhub: Boolean(env.finnhubKey),
    },
    warnings: report.warnings.slice(0, 30),
  };
};
