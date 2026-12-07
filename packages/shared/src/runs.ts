/**
 * Backtest results. Percentages are fractions: 0.12 means 12%.
 * A metric is null when it can't be computed (for example, win rate with no trades).
 */

export interface RunMetrics {
  startDate: string;
  endDate: string;
  tradingDays: number;
  startEquity: number;
  endEquity: number;
  totalReturn: number;
  cagr: number | null;
  /** Worst peak-to-trough fall, as a negative fraction (-0.2 = fell 20%). */
  maxDrawdown: number;
  /** Longest stretch, in trading days, spent below a previous high. */
  longestDrawdownDays: number;
  sharpe: number | null;
  sortino: number | null;
  winRate: number | null;
  profitFactor: number | null;
  /** Average gain of winning trades, as a fraction of the money put in. */
  avgWin: number | null;
  /** Average loss of losing trades, as a negative fraction. */
  avgLoss: number | null;
  /** Share of days with at least one position open. */
  exposure: number;
  tradeCount: number;
}

export interface PeriodMetrics {
  full: RunMetrics;
  inSample: RunMetrics | null;
  outOfSample: RunMetrics | null;
}

export type ExitReason =
  "rule" | "stopLoss" | "trailingStop" | "takeProfit" | "timeStop" | "endOfData";

export type Period = "inSample" | "outOfSample";

export interface Fill {
  /** Day the rules decided (after that day's close). */
  signalDate: string;
  /** Day the order filled, at the open. Always after signalDate. */
  date: string;
  /** Raw (as traded) price per share, after slippage. */
  price: number;
  /** Same price on the split/dividend adjusted scale the rules use. */
  adjPrice: number;
  /** The open before slippage, raw. */
  open: number;
  slippage: number;
  commission: number;
}

export interface TradeRecord {
  symbol: string;
  side: "long";
  shares: number;
  entry: Fill & { why: string };
  exit?: Fill & { reason: ExitReason; why: string; stopLevel?: number };
  /** Cash dividends received while holding. */
  dividends: number;
  /** Dollars, after costs and dividends. For open trades, marked at the last close. */
  pnl: number;
  /** pnl divided by the money spent on entry (including entry commission). */
  pnlPct: number;
  barsHeld: number;
  /** The period of the entry date. */
  period: Period;
  open: boolean;
}

export interface EquityPoint {
  date: string;
  equity: number;
  cash: number;
  positions: number;
  benchmark: number;
}

export interface RunNote {
  date: string;
  symbol?: string;
  kind: "orderCut" | "orderCancelled" | "split" | "dividend" | "missingBar" | "info";
  message: string;
}

export interface Verdict {
  level: "good" | "caution" | "warning" | "info";
  headline: string;
  details: string[];
}

export interface BacktestResult {
  engineVersion: string;
  range: { start: string; end: string };
  outOfSampleStart: string;
  /** First day every indicator had enough history to give a value. */
  firstTradableDate: string | null;
  initialCapital: number;
  metrics: PeriodMetrics;
  benchmark: { symbol: string; metrics: PeriodMetrics };
  verdict: Verdict;
  trades: TradeRecord[];
  equity: EquityPoint[];
  notes: RunNote[];
  /** Only in forward mode: positions, tomorrow's orders and waiting symbols after the last close. */
  endState?: EndState;
}

/** Stored in backtest_runs. Trades go to the trades collection. */
export interface BacktestRun {
  _id: string;
  strategyId: string;
  strategyVersionId: string;
  strategyVersion: number;
  contentHash: string;
  engineVersion: string;
  /** Data snapshot: only bars and corporate actions ingested by then are used. */
  snapshotAsOf: string;
  range: { start: string; end: string };
  split: { outOfSampleStart: string };
  status: "queued" | "running" | "complete" | "failed";
  jobId: string;
  metrics?: PeriodMetrics;
  benchmark?: { symbol: string; metrics: PeriodMetrics };
  verdict?: Verdict;
  firstTradableDate?: string | null;
  equity?: EquityPoint[];
  notes?: RunNote[];
  createdAt: Date;
}

export type Trade = TradeRecord & { _id: string; runId: string };

// ---------- Forward mode: where the rules stand after the last close ----------

/** An order the rules decided at the last close, to fill at the next open. */
export interface NextOrder {
  side: "buy" | "sell";
  symbol: string;
  signalDate: string;
  shares: number;
  why: string;
  reason?: ExitReason;
}

/** A position the rules would hold right now. Prices are raw (as traded). */
export interface HeldPosition {
  symbol: string;
  shares: number;
  entryDate: string;
  entryPrice: number;
  lastDate: string;
  lastClose: number;
  value: number;
  /** Dollars and fraction, after costs, including dividends. */
  pnl: number;
  pnlPct: number;
  barsHeld: number;
  /** The nearest protective stop, raw price, if the strategy has one. */
  stopLevel?: number;
  stopKind?: "stopLoss" | "trailingStop";
}

/** A symbol the rules don't own and don't want to buy, and why not. */
export interface WaitingSymbol {
  symbol: string;
  lastDate?: string;
  lastClose?: number;
  /** Plain-English entry conditions that weren't true at the last close. */
  blockedBy: string[];
  /** It passed every entry condition but there was no free slot. */
  noRoom?: boolean;
  /** Sold today, so the rules don't buy it back on the same day. */
  justSold?: boolean;
  /** No price for it on the last day. */
  noData?: boolean;
}

export interface EndState {
  /** Last trading day in the data: the close the rules last looked at. */
  asOf: string;
  cash: number;
  equity: number;
  positions: HeldPosition[];
  orders: NextOrder[];
  waiting: WaitingSymbol[];
}
