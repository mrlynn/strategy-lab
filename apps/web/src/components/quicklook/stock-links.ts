/** Where a ticker's full page lives. */
export function stockPath(symbol: string): string {
  return `/stocks/${encodeURIComponent(symbol.toUpperCase())}`;
}

const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,9}$/;

/**
 * The ticker a link points at when it's a stock page in this app
 * ("/stocks/NVDA", "/stocks/BRK.B#news"), else null. Other pages under
 * /stocks (the list, compare) don't count.
 */
export function stockLinkSymbol(href: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const m = /^\/stocks\/([^/]+)\/?$/.exec(url.pathname);
  if (!m) return null;
  let s: string;
  try {
    s = decodeURIComponent(m[1]!).toUpperCase();
  } catch {
    return null;
  }
  if (s === "COMPARE" || !TICKER.test(s)) return null;
  return s;
}
