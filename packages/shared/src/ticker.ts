/** The scrolling price strip across the top of every page. */
export type TickerSpeed = "slow" | "normal" | "fast";

export interface TickerSettings {
  enabled: boolean;
  /** Tickers in the order they scroll past. */
  symbols: string[];
  speed: TickerSpeed;
  /** Live prices while the market trades (free IEX feed through Alpaca, Finnhub as backup). */
  live: boolean;
  /** Briefly light a price up green or red when it changes. */
  flash: boolean;
  /** A tiny chart of the day next to each price. */
  chart: boolean;
  /** Desktop app only: the same prices in the Mac menu bar (the system tray on Windows and Linux). */
  menuBar: boolean;
  /** How the menu bar shows them: sliding past like the strip, or one stock at a time. */
  menuBarStyle: MenuBarStyle;
}

/** "scroll" slides the prices past; "cycle" shows one stock at a time. */
export type MenuBarStyle = "scroll" | "cycle";

export const MENU_BAR_STYLES: { value: MenuBarStyle; label: string; hint: string }[] = [
  { value: "scroll", label: "Scrolling", hint: "Prices slide past, like the strip in the app" },
  {
    value: "cycle",
    label: "One at a time",
    hint: "Shows one stock, then the next every few seconds",
  },
];

export function isMenuBarStyle(x: unknown): x is MenuBarStyle {
  return x === "scroll" || x === "cycle";
}

/** Defaults for the switches added after the ticker first shipped. */
export const TICKER_SWITCH_DEFAULTS = {
  live: true,
  flash: true,
  chart: true,
  /** Off until you switch it on in Settings. */
  menuBar: false,
} as const;

/** Fills in anything missing from older saved settings and drops junk. */
export function normalizeTickerSettings(input: Partial<TickerSettings>): TickerSettings {
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    enabled: bool(input.enabled, true),
    symbols: cleanTickerList(Array.isArray(input.symbols) ? input.symbols : []),
    speed: isTickerSpeed(input.speed) ? input.speed : "normal",
    live: bool(input.live, TICKER_SWITCH_DEFAULTS.live),
    flash: bool(input.flash, TICKER_SWITCH_DEFAULTS.flash),
    chart: bool(input.chart, TICKER_SWITCH_DEFAULTS.chart),
    menuBar: bool(input.menuBar, TICKER_SWITCH_DEFAULTS.menuBar),
    menuBarStyle: isMenuBarStyle(input.menuBarStyle) ? input.menuBarStyle : "scroll",
  };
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
    ...TICKER_SWITCH_DEFAULTS,
    menuBarStyle: "scroll",
  };
}

export function isTickerSpeed(x: unknown): x is TickerSpeed {
  return x === "slow" || x === "normal" || x === "fast";
}
