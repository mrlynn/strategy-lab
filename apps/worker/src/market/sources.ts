import { parseFredCsv, type EarningsEvent, type SeriesPoint } from "@strategy-lab/shared";

/**
 * Free sources for the market hub:
 * - FRED (St. Louis Fed): the CSV download behind every chart on
 *   fred.stlouisfed.org, no key needed. Index levels, Treasury yields, VIX,
 *   oil and the dollar, published the morning after each trading day.
 * - Alpaca crypto bars (same keys as stock prices):
 *   https://docs.alpaca.markets/reference/cryptobars-1
 * - Finnhub earnings calendar, optional free key (FINNHUB_API_KEY):
 *   https://finnhub.io/docs/api/earnings-calendar
 */

type FetchLike = typeof fetch;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * FRED's firewall drops requests whose user-agent has no "name/version"
 * token (Node's default "node", or a bare "StrategyLab (...)") without an
 * HTTP answer: the connection just closes, and fetch reports "fetch failed".
 * A product/version user-agent gets the CSV.
 */
export const FRED_USER_AGENT = "StrategyLab/1.0 (personal research app)";
const FRED_TIMEOUT_MS = 30_000;

export async function fetchFredSeries(
  id: string,
  from: string,
  fetchImpl: FetchLike = fetch,
): Promise<SeriesPoint[]> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${from}`;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetchImpl(url, {
        headers: { accept: "text/csv", "user-agent": FRED_USER_AGENT },
        signal: AbortSignal.timeout(FRED_TIMEOUT_MS),
      });
    } catch (e) {
      // Dropped connection or timeout: worth one more try before giving up.
      if (attempt < 2) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      const why = e instanceof Error && e.cause instanceof Error ? ` (${e.cause.message})` : "";
      throw new Error(`FRED ${id}: ${e instanceof Error ? e.message : String(e)}${why}`, {
        cause: e,
      });
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`FRED ${id}: HTTP ${res.status}`);
    const points = parseFredCsv(await res.text());
    if (!points.length) throw new Error(`FRED ${id}: no numbers in the download`);
    return points;
  }
}

interface AlpacaCryptoBar {
  t: string;
  c: number;
}

/** Daily closes (UTC days) for one crypto pair, oldest first. */
export async function fetchCryptoCloses(
  pair: string,
  from: string,
  keys?: { keyId: string; secretKey: string },
  fetchImpl: FetchLike = fetch,
): Promise<SeriesPoint[]> {
  const out: SeriesPoint[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      symbols: pair,
      timeframe: "1Day",
      start: from,
      limit: "1000",
      sort: "asc",
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const res = await fetchImpl(`https://data.alpaca.markets/v1beta3/crypto/us/bars?${params}`, {
      headers: {
        accept: "application/json",
        ...(keys ? { "APCA-API-KEY-ID": keys.keyId, "APCA-API-SECRET-KEY": keys.secretKey } : {}),
      },
    });
    if (!res.ok) throw new Error(`Alpaca crypto ${pair}: HTTP ${res.status}`);
    const body = (await res.json()) as {
      bars: Record<string, AlpacaCryptoBar[] | undefined>;
      next_page_token?: string | null;
    };
    for (const b of body.bars[pair] ?? []) out.push({ date: b.t.slice(0, 10), value: b.c });
    pageToken = body.next_page_token ?? undefined;
  } while (pageToken);
  return out;
}

interface FinnhubEarning {
  symbol?: string;
  date?: string;
  hour?: string;
  epsEstimate?: number | null;
  quarter?: number;
  year?: number;
}

/** Upcoming earnings for each symbol between two dates. Free plan: 60 calls a minute. */
export async function fetchEarnings(
  token: string,
  symbols: readonly string[],
  from: string,
  to: string,
  fetchImpl: FetchLike = fetch,
): Promise<EarningsEvent[]> {
  const out: EarningsEvent[] = [];
  for (const symbol of symbols) {
    const params = new URLSearchParams({ symbol, from, to, token });
    let res: Response;
    for (let attempt = 0; ; attempt++) {
      res = await fetchImpl(`https://finnhub.io/api/v1/calendar/earnings?${params}`);
      if (res.status !== 429 || attempt >= 2) break;
      await sleep(5000 * (attempt + 1));
    }
    if (res.status === 401 || res.status === 403)
      throw new Error("Finnhub refused the key. Check FINNHUB_API_KEY in .env.local.");
    if (!res.ok) throw new Error(`Finnhub earnings ${symbol}: HTTP ${res.status}`);
    const body = (await res.json()) as { earningsCalendar?: FinnhubEarning[] };
    for (const e of body.earningsCalendar ?? [])
      if (e.symbol && e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
        out.push({
          symbol: e.symbol.toUpperCase(),
          date: e.date,
          hour: e.hour ?? "",
          epsEstimate: e.epsEstimate ?? null,
          ...(e.quarter ? { quarter: e.quarter } : {}),
          ...(e.year ? { year: e.year } : {}),
        });
    await sleep(1100);
  }
  // One entry per company and day.
  const seen = new Set<string>();
  return out.filter((e) => {
    const k = `${e.symbol}:${e.date}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
