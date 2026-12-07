/** Number formatting shared by server and client components. Fractions in, text out. */

export const pct = (x: number | null | undefined, digits = 1): string =>
  x == null || !Number.isFinite(x) ? "—" : `${(x * 100).toFixed(digits)}%`;

export const signedPct = (x: number | null | undefined, digits = 1): string =>
  x == null || !Number.isFinite(x) ? "—" : `${x > 0 ? "+" : ""}${(x * 100).toFixed(digits)}%`;

export const money = (x: number | null | undefined, digits = 2): string =>
  x == null || !Number.isFinite(x)
    ? "—"
    : `${x < 0 ? "−" : ""}$${Math.abs(x).toLocaleString("en-US", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })}`;

export const fixed = (x: number | null | undefined, digits = 2): string =>
  x == null || !Number.isFinite(x) ? "—" : x.toFixed(digits);

export const int = (x: number | null | undefined): string =>
  x == null || !Number.isFinite(x) ? "—" : Math.round(x).toLocaleString("en-US");

/** "2024-03-05" -> "Mar 5, 2024". Dates are calendar days, so format in UTC. */
export const day = (d: string | null | undefined): string =>
  d
    ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";

/** Names for the default ETF list, so tickers mean something. */
export const ETF_NAMES: Record<string, string> = {
  SPY: "S&P 500 (500 largest US companies)",
  QQQ: "Nasdaq 100 (big, tech-heavy companies)",
  IWM: "Russell 2000 (small US companies)",
  DIA: "Dow Jones (30 large US companies)",
  XLK: "Technology sector",
  XLF: "Financials sector",
  XLE: "Energy sector",
  XLV: "Health care sector",
  XLI: "Industrials sector",
  XLP: "Consumer staples sector",
  XLY: "Consumer discretionary sector",
  XLU: "Utilities sector",
  XLB: "Materials sector",
};
