import type { JobType } from "@strategy-lab/shared";
import { addStocksHandler } from "./add-stocks";
import { backtest } from "./backtest";
import { dailyUpdateHandler } from "./daily-update";
import { echo } from "./echo";
import { refreshMarketHandler } from "./market";
import { refreshNewsHandler } from "./news";
import { refreshPoliticiansHandler } from "./politicians";
import { refreshBars } from "./refresh-bars";
import { lookUpStockHandler, refreshScreenerHandler, refreshSymbolsHandler } from "./research";
import { sweepHandler } from "./sweep";
import type { JobHandler } from "./types";

export const handlers: { [T in JobType]: JobHandler<T> } = {
  echo,
  backtest,
  "refresh-bars": refreshBars,
  "add-stocks": addStocksHandler,
  "daily-update": dailyUpdateHandler,
  "refresh-symbols": refreshSymbolsHandler,
  "refresh-screener": refreshScreenerHandler,
  "look-up-stock": lookUpStockHandler,
  "refresh-politicians": refreshPoliticiansHandler,
  "refresh-news": refreshNewsHandler,
  "refresh-market": refreshMarketHandler,
  sweep: sweepHandler,
};

export type { JobContext, JobHandler } from "./types";
