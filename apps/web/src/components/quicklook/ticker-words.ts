import { sp500Member } from "@strategy-lab/shared";

/** Funds people mention by ticker that aren't S&P 500 members. */
const FUNDS = new Set(
  "SPY QQQ IWM DIA VOO VTI VT VXUS IVV SCHD XLK XLF XLE XLV XLI XLP XLY XLU XLB XLC XLRE SMH SOXX ARKK GLD SLV TLT HYG LQD BND AGG EFA EEM IBIT".split(
    " ",
  ),
);

/**
 * Tickers that are also everyday words or finance abbreviations ("IT", "ON",
 * "MA" for moving average, "DOW" for the Dow Jones). In prose these are far
 * more likely to be the word, so they're never turned into links on their own.
 */
const WORDS = new Set(
  "ALL ARE BE IT ON SO NOW KEY LOW HAS CAT FAST WELL PM MA DOW ES DE IP IR EW EG MO HD EL ED CB CF BR TT GL FE LH NI RF RL SN SW WY BALL COST LIN FANG Q P".split(
    " ",
  ),
);

/** Word-like ticker candidates: NVDA, BRK.B, $TSLA. */
const CANDIDATE = /(^|[^A-Za-z0-9$.])\$?([A-Z]{2,5}(?:\.[A-Z])?)(?![A-Za-z0-9])/g;

/** True when `word` should read as a ticker in running text. */
export function isTickerWord(word: string, extra?: ReadonlySet<string>): boolean {
  if (extra?.has(word)) return true;
  if (WORDS.has(word)) return false;
  return FUNDS.has(word) || sp500Member(word) != null;
}

export type TickerPart = string | { symbol: string; text: string };

/** Splits running text into plain strings and the tickers inside it. */
export function splitTickers(text: string, extra?: ReadonlySet<string>): TickerPart[] {
  const out: TickerPart[] = [];
  let at = 0;
  for (const m of text.matchAll(CANDIDATE)) {
    const symbol = m[2]!;
    if (!isTickerWord(symbol, extra)) continue;
    const start = m.index + m[1]!.length;
    const end = m.index + m[0].length;
    if (start > at) out.push(text.slice(at, start));
    out.push({ symbol, text: text.slice(start, end) });
    at = end;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
