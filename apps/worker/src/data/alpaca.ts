import type { CorporateAction, RawBar } from "@strategy-lab/engine";

/**
 * Alpaca market data (free "Basic" plan): daily SIP bars since 2016 as long as
 * the request ends at least 15 minutes ago. Docs:
 * https://docs.alpaca.markets/us/reference/stockbars
 * https://docs.alpaca.markets/reference/corporateactions-1
 */

const BASE = "https://data.alpaca.markets";
/** Asset lookups live on the trading API. Paper keys only work on the paper host. */
const TRADING_BASE = "https://paper-api.alpaca.markets";

/** What Alpaca knows about a ticker. https://docs.alpaca.markets/reference/get-v2-assets-symbol_or_asset_id */
export interface AlpacaAsset {
  symbol: string;
  name: string;
  exchange: string;
  /** "us_equity" for stocks and ETFs. */
  class: string;
  /** "active" or "inactive" (delisted). */
  status: string;
  tradable: boolean;
}

export interface AlpacaKeys {
  keyId: string;
  secretKey: string;
}

type FetchLike = typeof fetch;

interface AlpacaBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** One stock's snapshot: https://docs.alpaca.markets/reference/stocksnapshots-1 */
export interface AlpacaSnapshot {
  latestTrade?: { t: string; p: number } | null;
  minuteBar?: (AlpacaBar & { vw?: number }) | null;
  dailyBar?: (AlpacaBar & { vw?: number }) | null;
  prevDailyBar?: (AlpacaBar & { vw?: number }) | null;
}

const nyDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Alpaca stamps daily bars at midnight New York time; we key bars by that trading date. */
export function alpacaBarDate(t: string): string {
  return nyDate.format(new Date(t));
}

export class AlpacaClient {
  constructor(
    private readonly keys: AlpacaKeys,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private async get<T>(
    path: string,
    params: Record<string, string>,
    base: string = BASE,
    allow404 = false,
  ): Promise<T | null> {
    const query = new URLSearchParams(params).toString();
    const url = `${base}${path}${query ? `?${query}` : ""}`;
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(url, {
        headers: {
          "APCA-API-KEY-ID": this.keys.keyId,
          "APCA-API-SECRET-KEY": this.keys.secretKey,
          accept: "application/json",
        },
      });
      if (res.status === 429 && attempt < 5) {
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      if (res.status === 401 || res.status === 403)
        throw new Error(
          "Alpaca refused the API keys. Check ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY in .env.local (they come from your paper trading account).",
        );
      if (res.status === 404 && allow404) return null;
      if (!res.ok)
        throw new Error(
          `Alpaca ${path} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`,
        );
      return (await res.json()) as T;
    }
  }

  /** Looks a ticker up. Null when Alpaca has never heard of it. */
  async asset(symbol: string): Promise<AlpacaAsset | null> {
    return this.get<AlpacaAsset>(
      `/v2/assets/${encodeURIComponent(symbol)}`,
      {},
      TRADING_BASE,
      true,
    );
  }

  /**
   * Every active US stock and fund Alpaca lists (about 12,000), for the search box.
   * One request; the endpoint isn't paginated.
   */
  async assets(): Promise<AlpacaAsset[]> {
    return (await this.get<AlpacaAsset[]>(
      "/v2/assets",
      { status: "active", asset_class: "us_equity" },
      TRADING_BASE,
    ))!;
  }

  /**
   * Latest trade, latest minute bar and today's daily bar for many symbols, from
   * the free IEX feed. Used by the live alert checks during the day.
   */
  async snapshots(symbols: readonly string[]): Promise<Record<string, AlpacaSnapshot>> {
    const out: Record<string, AlpacaSnapshot> = {};
    for (let i = 0; i < symbols.length; i += 100) {
      const body = await this.get<Record<string, AlpacaSnapshot>>("/v2/stocks/snapshots", {
        symbols: symbols.slice(i, i + 100).join(","),
        feed: "iex",
      });
      Object.assign(out, body ?? {});
    }
    return out;
  }

  /** Raw (unadjusted) daily bars for several symbols, following pagination. */
  async dailyBars(
    symbols: readonly string[],
    start: string,
    end: string,
    adjustment: "raw" | "all" = "raw",
    feed: "sip" | "iex" = "sip",
  ): Promise<Record<string, RawBar[]>> {
    const out: Record<string, RawBar[]> = {};
    for (const s of symbols) out[s] = [];
    let pageToken: string | undefined;
    do {
      const body = (await this.get<{
        bars: Record<string, AlpacaBar[]> | null;
        next_page_token: string | null;
      }>("/v2/stocks/bars", {
        symbols: symbols.join(","),
        timeframe: "1Day",
        start,
        end,
        adjustment,
        feed,
        limit: "10000",
        sort: "asc",
        ...(pageToken ? { page_token: pageToken } : {}),
      }))!;
      for (const [sym, bars] of Object.entries(body.bars ?? {})) {
        const list = (out[sym] ??= []);
        for (const b of bars)
          list.push({ date: alpacaBarDate(b.t), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
      }
      pageToken = body.next_page_token ?? undefined;
    } while (pageToken);
    return out;
  }

  /**
   * Splits and cash dividends. Alpaca filters this endpoint by processing
   * date, so we ask one year at a time to stay well inside any range limit.
   */
  async corporateActions(
    symbols: readonly string[],
    start: string,
    end: string,
  ): Promise<CorporateAction[]> {
    const out: CorporateAction[] = [];
    for (const [from, to] of yearWindows(start, end)) {
      let pageToken: string | undefined;
      do {
        const body = (await this.get<{
          corporate_actions: {
            forward_splits?: {
              symbol: string;
              ex_date: string;
              new_rate: number;
              old_rate: number;
            }[];
            reverse_splits?: {
              symbol: string;
              ex_date: string;
              new_rate: number;
              old_rate: number;
            }[];
            cash_dividends?: { symbol: string; ex_date: string; rate: number }[];
          };
          next_page_token: string | null;
        }>("/v1/corporate-actions", {
          symbols: symbols.join(","),
          types: "forward_split,reverse_split,cash_dividend",
          start: from,
          end: to,
          limit: "1000",
          ...(pageToken ? { page_token: pageToken } : {}),
        }))!;
        const ca = body.corporate_actions ?? {};
        for (const s of [...(ca.forward_splits ?? []), ...(ca.reverse_splits ?? [])]) {
          if (s.ex_date && s.old_rate > 0)
            out.push({
              symbol: s.symbol,
              exDate: s.ex_date,
              type: "split",
              ratio: s.new_rate / s.old_rate,
            });
        }
        for (const d of ca.cash_dividends ?? []) {
          if (d.ex_date && d.rate > 0)
            out.push({ symbol: d.symbol, exDate: d.ex_date, type: "dividend", amount: d.rate });
        }
        pageToken = body.next_page_token ?? undefined;
      } while (pageToken);
    }
    // The same action can show up in two windows; keep one.
    const seen = new Set<string>();
    return out.filter((a) => {
      const k = `${a.symbol}|${a.exDate}|${a.type}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
}

export function yearWindows(start: string, end: string): [string, string][] {
  const out: [string, string][] = [];
  let y = Number(start.slice(0, 4));
  let from = start;
  while (from <= end) {
    const yearEnd = `${y}-12-31`;
    const to = yearEnd < end ? yearEnd : end;
    out.push([from, to]);
    y++;
    from = `${y}-01-01`;
  }
  return out;
}
