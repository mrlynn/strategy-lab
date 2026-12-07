/** One trading day for one symbol, raw (as traded) prices. Dates are YYYY-MM-DD. */
export interface RawBar {
  date: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface CorporateAction {
  symbol: string;
  /** First day the stock trades without the split/dividend. */
  exDate: string;
  type: "split" | "dividend";
  /** Shares after / shares before: 4 for a 4-for-1 split, 0.1 for a 1-for-10 reverse split. */
  ratio?: number;
  /** Cash per share. */
  amount?: number;
}

/** Raw bars plus the split/dividend adjusted series the rules read. */
export interface AdjustedSeries {
  symbol: string;
  dates: string[];
  raw: { o: number[]; h: number[]; l: number[]; c: number[]; v: number[] };
  adj: { o: number[]; h: number[]; l: number[]; c: number[]; v: number[] };
  /** adjusted price = raw price × factor. */
  factor: number[];
  /** Splits and dividends by ex-date, for share and cash accounting. */
  actionsByDate: Map<string, CorporateAction[]>;
}
