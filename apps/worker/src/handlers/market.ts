import { getJobEnv } from "../env";
import { refreshMarket } from "../market/refresh";
import type { JobHandler } from "./types";

/** Nightly after new prices, and from the market hub's "Update now". */
export const refreshMarketHandler: JobHandler<"refresh-market"> = async (_job, ctx) => {
  const { env, settings } = await getJobEnv(ctx.db);
  return refreshMarket(ctx.db, env, settings, { onProgress: (p, m) => ctx.progress(p, m) });
};
