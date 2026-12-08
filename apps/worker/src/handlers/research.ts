import { AlpacaClient } from "../data/alpaca";
import { TiingoClient } from "../data/tiingo";
import { NO_ALPACA_KEYS, getJobEnv } from "../env";
import { lookUpStock, refreshScreener, refreshSymbolDirectory } from "../research";
import { nyClock } from "../schedule";
import type { JobHandler } from "./types";

/** Downloads the list of every US stock and fund ticker for the search box. */
export const refreshSymbolsHandler: JobHandler<"refresh-symbols"> = async (_job, ctx) => {
  const { env } = await getJobEnv(ctx.db);
  if (!env.alpaca) return { skipped: true, reason: NO_ALPACA_KEYS };
  await ctx.progress(10, "Downloading the ticker list from Alpaca");
  const count = await refreshSymbolDirectory(ctx.db, new AlpacaClient(env.alpaca));
  await ctx.progress(100, `${count} tickers ready to search`);
  return { count };
};

/** Evening screener pass: S&P 500 prices (when switched on), then everyone's numbers. */
export const refreshScreenerHandler: JobHandler<"refresh-screener"> = async (job, ctx) => {
  const { env } = await getJobEnv(ctx.db);
  return refreshScreener(ctx.db, {
    ...(env.alpaca ? { alpaca: new AlpacaClient(env.alpaca) } : {}),
    dataStart: env.dataStart,
    tradingDate: job.payload.tradingDate,
    onProgress: (p, m) => ctx.progress(p, m),
  });
};

/** Gets one ticker's prices and facts for its research page. */
export const lookUpStockHandler: JobHandler<"look-up-stock"> = async (job, ctx) => {
  const { env } = await getJobEnv(ctx.db);
  if (!env.alpaca) throw new Error(NO_ALPACA_KEYS);
  return lookUpStock(ctx.db, job.payload.symbol.toUpperCase(), {
    alpaca: new AlpacaClient(env.alpaca),
    ...(env.tiingoToken ? { tiingo: new TiingoClient(env.tiingoToken) } : {}),
    dataStart: env.dataStart,
    tradingDate: nyClock(new Date()).date,
    onProgress: (p, m) => ctx.progress(p, m),
  });
};
