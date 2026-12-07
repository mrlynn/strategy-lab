import type { JobType } from "@strategy-lab/shared";
import { backtest } from "./backtest";
import { echo } from "./echo";
import { refreshBars } from "./refresh-bars";
import type { JobHandler } from "./types";

export const handlers: { [T in JobType]: JobHandler<T> } = {
  echo,
  backtest,
  "refresh-bars": refreshBars,
};

export type { JobContext, JobHandler } from "./types";
