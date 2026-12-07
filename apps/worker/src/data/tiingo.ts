/**
 * Tiingo end-of-day prices, free tier (500 symbols a month, 50 requests an
 * hour). Used only to cross-check Alpaca, never as the main source.
 * Docs: https://www.tiingo.com/documentation/end-of-day
 */

export interface TiingoBar {
  date: string;
  close: number;
  adjClose: number;
  divCash: number;
  splitFactor: number;
}

export class TiingoClient {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  /**
   * Name and a short description of the company. Free tier, one request.
   * https://www.tiingo.com/documentation/end-of-day ("Meta Endpoint"). Null if unknown.
   */
  async meta(
    symbol: string,
  ): Promise<{ name?: string; description?: string; exchangeCode?: string } | null> {
    const url = `https://api.tiingo.com/tiingo/daily/${encodeURIComponent(symbol.toLowerCase().replace(".", "-"))}`;
    const res = await this.fetchImpl(url, {
      headers: { Authorization: `Token ${this.token}`, accept: "application/json" },
    });
    if (res.status === 404) return null;
    if (res.status === 401 || res.status === 403)
      throw new Error("Tiingo refused the token. Check TIINGO_API_TOKEN in .env.local.");
    if (res.status === 429)
      throw new Error("Tiingo's free tier allows 50 requests an hour; try again later.");
    if (!res.ok) throw new Error(`Tiingo ${symbol} failed: HTTP ${res.status}`);
    const body = (await res.json()) as {
      name?: string;
      description?: string;
      exchangeCode?: string;
    };
    return {
      ...(body.name ? { name: body.name } : {}),
      ...(body.description ? { description: body.description.trim() } : {}),
      ...(body.exchangeCode ? { exchangeCode: body.exchangeCode } : {}),
    };
  }

  async dailyPrices(symbol: string, start: string, end: string): Promise<TiingoBar[]> {
    const url = `https://api.tiingo.com/tiingo/daily/${encodeURIComponent(symbol.toLowerCase())}/prices?${new URLSearchParams({ startDate: start, endDate: end, format: "json" })}`;
    const res = await this.fetchImpl(url, {
      headers: { Authorization: `Token ${this.token}`, accept: "application/json" },
    });
    if (res.status === 401 || res.status === 403)
      throw new Error("Tiingo refused the token. Check TIINGO_API_TOKEN in .env.local.");
    if (res.status === 429)
      throw new Error("Tiingo's free tier allows 50 requests an hour; try again later.");
    if (!res.ok)
      throw new Error(
        `Tiingo ${symbol} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`,
      );
    const rows = (await res.json()) as {
      date: string;
      close: number;
      adjClose: number;
      divCash: number;
      splitFactor: number;
    }[];
    return rows.map((r) => ({
      date: r.date.slice(0, 10),
      close: r.close,
      adjClose: r.adjClose,
      divCash: r.divCash,
      splitFactor: r.splitFactor,
    }));
  }
}
