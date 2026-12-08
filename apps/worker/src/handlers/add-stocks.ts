import { updateMyStock } from "@strategy-lab/db";
import { AlpacaClient } from "../data/alpaca";
import { NO_ALPACA_KEYS, getJobEnv } from "../env";
import { addStocks } from "../services";
import type { JobHandler } from "./types";

/** Checks tickers typed on the My stocks page and downloads their price history. */
export const addStocksHandler: JobHandler<"add-stocks"> = async (job, ctx) => {
  const { env } = await getJobEnv(ctx.db);
  if (!env.alpaca) {
    for (const s of job.payload.symbols)
      await updateMyStock(ctx.db, s, { status: "failed", message: NO_ALPACA_KEYS });
    return { skipped: true, reason: "No Alpaca keys configured." };
  }
  const report = await addStocks(ctx.db, job.payload.symbols, {
    alpaca: new AlpacaClient(env.alpaca),
    dataStart: env.dataStart,
    onProgress: (p, m) => ctx.progress(p, m),
  });
  return { ...report, warnings: report.warnings.slice(0, 50) };
};
