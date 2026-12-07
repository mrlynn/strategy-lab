export interface RunMetrics {
  cagr: number;
  maxDrawdown: number;
  sharpe: number;
  sortino: number;
  winRate: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  exposure: number;
  tradeCount: number;
}

export interface BacktestRun {
  _id: string;
  strategyId: string;
  strategyVersionId: string;
  strategyVersion: number;
  /** Data snapshot date: only corporate actions known by then are applied. */
  snapshotAsOf: string;
  range: { start: string; end: string };
  split: { outOfSampleStart: string };
  status: "queued" | "running" | "complete" | "failed";
  jobId: string;
  metrics?: {
    inSample: RunMetrics;
    outOfSample: RunMetrics;
    benchmark: RunMetrics & { symbol: string };
  };
  createdAt: Date;
}

export interface Trade {
  _id: string;
  runId: string;
  symbol: string;
  side: "long" | "short";
  entry: { date: string; price: number };
  exit?: { date: string; price: number; reason: "signal" | "stop" | "end" };
  quantity: number;
  pnl?: number;
  pnlPct?: number;
}
