/**
 * The indicators the trading chart can show, with a plain-words tip for
 * each. `term` points at the glossary entry the tip links to.
 */

export type Overlay =
  "sma20" | "sma50" | "sma200" | "ema20" | "bbands" | "donchian" | "supertrend" | "psar";
export type Lower = "volume" | "rsi" | "macd" | "stoch" | "adx" | "atr" | "obv";

export const UP = "#34C759";
export const DOWN = "#FF3B30";

export interface IndicatorDef<T extends string> {
  id: T;
  label: string;
  term: string;
  color: string;
  /** What it is, in one or two plain sentences. */
  what: string;
  /** How people read it. */
  read?: string;
}

export const OVERLAYS: IndicatorDef<Overlay>[] = [
  {
    id: "sma20",
    label: "20-day avg",
    term: "sma",
    color: "#E0A800",
    what: "Average close of the last 20 trading days (about a month): the short-term trend.",
  },
  {
    id: "sma50",
    label: "50-day avg",
    term: "sma",
    color: "#FF9500",
    what: "Average close of the last 50 trading days (about 2 months): the medium-term trend.",
  },
  {
    id: "sma200",
    label: "200-day avg",
    term: "sma",
    color: "#AF52DE",
    what: "Average close of the last 200 trading days (about 10 months): the long-term trend. A fall below it is a classic warning sign.",
  },
  {
    id: "ema20",
    label: "20-day EMA",
    term: "ema",
    color: "#5E5CE6",
    what: "Like the 20-day average, but recent days count more, so it turns sooner.",
  },
  {
    id: "bbands",
    label: "Bollinger Bands",
    term: "bbands",
    color: "#30B0C7",
    what: "Lines two 'typical swings' above and below the 20-day average. They widen when the stock gets jumpy; closes outside them are unusually big moves.",
  },
  {
    id: "donchian",
    label: "20-day high/low",
    term: "donchian",
    color: "#8E8E93",
    what: "The highest and lowest prices of the last 20 days (a Donchian channel).",
    read: "A close above the top line is a new 20-day high, the classic 'breakout'. A close below the bottom is a breakdown.",
  },
  {
    id: "supertrend",
    label: "Supertrend",
    term: "supertrend",
    color: UP,
    what: "A line that trails the price: green below it while the trend is up, red above it while it's down.",
    read: "When the price closes through the line it flips color: that's the trend changing. Many people use it as a trailing stop.",
  },
  {
    id: "psar",
    label: "Parabolic SAR",
    term: "psar",
    color: "#FF2D55",
    what: "Dots that chase the price and flip sides when the trend turns.",
    read: "Dots under the price mean up, dots above mean down. They flip a lot when the price goes sideways, so they work best in clear trends.",
  },
];

export const LOWERS: IndicatorDef<Lower>[] = [
  {
    id: "volume",
    label: "Volume",
    term: "volume",
    color: "#8E8E93",
    what: "Shares traded each day, green on up days and red on down days.",
  },
  {
    id: "rsi",
    label: "RSI",
    term: "rsi",
    color: "#0A84FF",
    what: "0 to 100: how much the last 14 days were up versus down. Over 70 it rose fast, under 30 it fell fast.",
  },
  {
    id: "macd",
    label: "MACD",
    term: "macd",
    color: "#0A84FF",
    what: "The gap between a fast and a slow average. Bars above zero mean momentum is up; the lines crossing marks a change in momentum.",
  },
  {
    id: "stoch",
    label: "Stochastic",
    term: "stochastic",
    color: "#0A84FF",
    what: "0 to 100: where today's close sits in the range of the last 14 days. 100 is the top of the range, 0 the bottom.",
    read: "Over 80 is 'stretched up', under 20 'stretched down'. The blue line crossing the orange one hints momentum is turning.",
  },
  {
    id: "adx",
    label: "ADX",
    term: "adx",
    color: "#FF9500",
    what: "How strong the trend is (0 to 100), up or down. Under 20 the stock is drifting sideways; over 25 it's trending.",
    read: "The green line above the red one means the push is upward; red above green means downward.",
  },
  {
    id: "atr",
    label: "ATR",
    term: "atr",
    color: "#BF5AF2",
    what: "How many dollars the price typically moves in a day (average true range, 14 days).",
    read: "Rising ATR means the stock is getting jumpier. Handy for setting stops: a stop 2 ATRs away gives normal wiggles room.",
  },
  {
    id: "obv",
    label: "OBV",
    term: "obv",
    color: "#30B0C7",
    what: "On-balance volume: a running total that adds up-day volume and takes away down-day volume.",
    read: "The number doesn't matter, the direction does. OBV rising while the price is flat suggests buyers are quietly piling in.",
  },
];

/** Where the chart remembers which indicators you had on. */
export const INDICATOR_STORAGE_KEY = "strategy-lab:chart-indicators";

export function readSavedIndicators(): { overlays: Overlay[]; lowers: Lower[] } | null {
  try {
    const raw = window.localStorage.getItem(INDICATOR_STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { overlays?: unknown; lowers?: unknown };
    const ok = <T extends string>(list: unknown, defs: IndicatorDef<T>[]) =>
      Array.isArray(list) ? defs.map((d) => d.id).filter((id) => list.includes(id)) : [];
    return { overlays: ok(v.overlays, OVERLAYS), lowers: ok(v.lowers, LOWERS) };
  } catch {
    return null;
  }
}

export function saveIndicators(overlays: Overlay[], lowers: Lower[]): void {
  try {
    window.localStorage.setItem(INDICATOR_STORAGE_KEY, JSON.stringify({ overlays, lowers }));
  } catch {
    // Private mode or storage full: the choice just isn't remembered.
  }
}
