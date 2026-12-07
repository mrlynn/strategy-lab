/** Daily bars for the trading chart and what-ifs. Safe in client components. */
export interface ChartData {
  symbol: string;
  dates: string[];
  /** Prices adjusted for splits only ("as traded"), so the last close is the real one. */
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  /** Shares traded, adjusted for splits. */
  v: number[];
  /** Multiply an "as traded" price by this to also adjust for dividends (≤ 1). */
  divFactor: number[];
  /** S&P 500 (SPY) closes adjusted for splits and dividends, aligned to `dates`. */
  spy: (number | null)[];
}

/** A note pinned to a day, as the chart and notes list show it. */
export interface NoteView {
  id: string;
  date: string;
  text: string;
}

/** A price alert, as the chart and alert list show it. Prices are as traded. */
export interface AlertView {
  id: string;
  symbol: string;
  direction: "above" | "below";
  price: number;
  note?: string;
  status: "active" | "triggered";
  createdAt: string;
  triggeredDate?: string;
  triggeredClose?: number;
}
