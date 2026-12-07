import type { JobHandler } from "./types";

/** Placeholder until the Milestone 1 engine lands. */
export const backtest: JobHandler<"backtest"> = async () => {
  throw new Error("Backtests are not implemented yet (Milestone 1).");
};
