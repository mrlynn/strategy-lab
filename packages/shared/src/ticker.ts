/** The scrolling price strip across the top of every page. */
export type TickerSpeed = "slow" | "normal" | "fast";

export interface TickerSettings {
  enabled: boolean;
  /** Tickers in the order they scroll past. */
  symbols: string[];
  speed: TickerSpeed;
}

/** The big three market funds everyone glances at: S&P 500, Nasdaq 100, Dow. */
export const TICKER_STARTERS = ["SPY", "QQQ", "DIA"] as const;

export const TICKER_MAX_SYMBOLS = 40;

export const TICKER_SPEEDS: { value: TickerSpeed; label: string; hint: string }[] = [
  { value: "slow", label: "Slow", hint: "Easy to read" },
  { value: "normal", label: "Normal", hint: "Like a TV news ticker" },
  { value: "fast", label: "Fast", hint: "Gets through a long list quickly" },
];

/** Pixels per second the strip moves at. */
export const TICKER_PX_PER_SEC: Record<TickerSpeed, number> = { slow: 30, normal: 55, fast: 95 };

const TICKER_RE = /^[A-Z]{1,5}([./][A-Z]{1,2})?$/;

/** "$aapl " -> "AAPL"; null if it doesn't look like a ticker. */
export function cleanTicker(raw: string): string | null {
  const s = raw.trim().replace(/^\$/, "").toUpperCase();
  return TICKER_RE.test(s) ? s : null;
}

/** Valid, de-duplicated, capped list, keeping the given order. */
export function cleanTickerList(raw: readonly string[]): string[] {
  const out: string[] = [];
  for (const r of raw) {
    const s = cleanTicker(r);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= TICKER_MAX_SYMBOLS) break;
  }
  return out;
}

/** What the strip shows before it's ever been set up: the market funds, then your own stocks. */
export function defaultTickerSettings(ownSymbols: readonly string[]): TickerSettings {
  return {
    enabled: true,
    symbols: cleanTickerList([...TICKER_STARTERS, ...ownSymbols]),
    speed: "normal",
  };
}

export function isTickerSpeed(x: unknown): x is TickerSpeed {
  return x === "slow" || x === "normal" || x === "fast";
}
