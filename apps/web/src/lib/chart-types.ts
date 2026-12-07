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
