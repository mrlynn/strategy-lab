import "server-only";
import type { SnapshotLike, StreamState, LiveTrade, TradingDay } from "@strategy-lab/shared";

/**
 * Alpaca's free ("Basic") market data, server side only so the keys never
 * reach the browser. Real-time prices on this plan come from IEX, one stock
 * exchange, which is why they can be a few cents off the official price.
 *
 * Docs: https://docs.alpaca.markets/docs/real-time-stock-pricing-data
 *       https://docs.alpaca.markets/docs/about-market-data-api (limits: 30 live symbols, 1 connection)
 */

const DATA = "https://data.alpaca.markets";
const TRADING = "https://paper-api.alpaca.markets";
const STREAM = "wss://stream.data.alpaca.markets/v2/iex";
/** The free plan streams up to 30 symbols at once. */
export const ALPACA_STREAM_LIMIT = 30;

export interface AlpacaKeys {
  keyId: string;
  secretKey: string;
}

export function alpacaKeys(env: NodeJS.ProcessEnv = process.env): AlpacaKeys | null {
  const keyId = env.ALPACA_API_KEY_ID?.trim();
  const secretKey = (env.ALPACA_API_SECRET_KEY || env.ALPACA_API_SECRET)?.trim();
  return keyId && secretKey ? { keyId, secretKey } : null;
}

async function get<T>(keys: AlpacaKeys, url: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      "APCA-API-KEY-ID": keys.keyId,
      "APCA-API-SECRET-KEY": keys.secretKey,
      accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Alpaca ${res.status} for ${new URL(url).pathname}`);
  return (await res.json()) as T;
}

/** Latest trade plus today's and yesterday's daily bars, for many symbols in one call. */
export async function fetchSnapshots(
  keys: AlpacaKeys,
  symbols: readonly string[],
): Promise<Record<string, SnapshotLike>> {
  if (!symbols.length) return {};
  const q = new URLSearchParams({ symbols: symbols.join(","), feed: "iex" });
  const body = await get<
    Record<string, SnapshotLike> & { snapshots?: Record<string, SnapshotLike> }
  >(keys, `${DATA}/v2/stocks/snapshots?${q}`);
  return body.snapshots ?? body;
}

/** 5-minute bars since `start`, for the ticker's mini charts. */
export async function fetchFiveMinuteBars(
  keys: AlpacaKeys,
  symbols: readonly string[],
  start: Date,
): Promise<Record<string, { t: string; c: number }[]>> {
  const out: Record<string, { t: string; c: number }[]> = {};
  if (!symbols.length) return out;
  let page: string | undefined;
  for (let i = 0; i < 10; i++) {
    const q = new URLSearchParams({
      symbols: symbols.join(","),
      timeframe: "5Min",
      start: start.toISOString(),
      feed: "iex",
      limit: "10000",
      sort: "asc",
    });
    if (page) q.set("page_token", page);
    const body = await get<{
      bars?: Record<string, { t: string; c: number }[]>;
      next_page_token?: string | null;
    }>(keys, `${DATA}/v2/stocks/bars?${q}`);
    for (const [s, list] of Object.entries(body.bars ?? {})) (out[s] ??= []).push(...list);
    page = body.next_page_token ?? undefined;
    if (!page) break;
  }
  return out;
}

/** A full candle as Alpaca sends it; `vw` is that candle's own volume-weighted price. */
export interface AlpacaBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  vw?: number;
}

/** A snapshot with every part filled in (the ticker only reads some of it). */
export interface FullSnapshot {
  latestTrade?: { t: string; p: number } | null;
  minuteBar?: AlpacaBar | null;
  dailyBar?: AlpacaBar | null;
  prevDailyBar?: AlpacaBar | null;
}

export async function fetchFullSnapshots(
  keys: AlpacaKeys,
  symbols: readonly string[],
): Promise<Record<string, FullSnapshot>> {
  const out: Record<string, FullSnapshot> = {};
  for (let i = 0; i < symbols.length; i += 100) {
    const part = symbols.slice(i, i + 100);
    Object.assign(out, (await fetchSnapshots(keys, part)) as Record<string, FullSnapshot>);
  }
  return out;
}

/**
 * Candles of any size ("1Min", "5Min", "15Min", "1Day") for several symbols,
 * from the free IEX feed, following pages.
 */
export async function fetchBars(
  keys: AlpacaKeys,
  symbols: readonly string[],
  timeframe: string,
  start: Date,
  end?: Date,
  /**
   * "iex" (default) is real time but sees one exchange; "sip" sees every
   * exchange, and the free plan allows it for anything older than 15 minutes.
   */
  feed: "iex" | "sip" = "iex",
): Promise<Record<string, AlpacaBar[]>> {
  const out: Record<string, AlpacaBar[]> = {};
  if (!symbols.length) return out;
  let page: string | undefined;
  for (let i = 0; i < 20; i++) {
    const q = new URLSearchParams({
      symbols: symbols.join(","),
      timeframe,
      start: start.toISOString(),
      feed,
      limit: "10000",
      sort: "asc",
    });
    if (end) q.set("end", end.toISOString());
    if (page) q.set("page_token", page);
    const body = await get<{
      bars?: Record<string, AlpacaBar[]>;
      next_page_token?: string | null;
    }>(keys, `${DATA}/v2/stocks/bars?${q}`);
    for (const [s, list] of Object.entries(body.bars ?? {})) (out[s] ??= []).push(...list);
    page = body.next_page_token ?? undefined;
    if (!page) break;
  }
  return out;
}

export interface AlpacaNews {
  id: number;
  headline: string;
  url: string;
  source: string;
  created_at: string;
  symbols: string[];
}

/** Recent news for some stocks, newest first. https://docs.alpaca.markets/reference/news-3 */
export async function fetchNews(
  keys: AlpacaKeys,
  symbols: readonly string[],
  start: Date,
  limit = 50,
): Promise<AlpacaNews[]> {
  if (!symbols.length) return [];
  const q = new URLSearchParams({
    symbols: symbols.join(","),
    start: start.toISOString(),
    limit: String(Math.min(limit, 50)),
    sort: "desc",
  });
  const body = await get<{ news?: AlpacaNews[] }>(keys, `${DATA}/v1beta1/news?${q}`);
  return body.news ?? [];
}

/**
 * Crypto candles (Bitcoin, Ether), which trade around the clock. Real time on
 * the free plan. https://docs.alpaca.markets/reference/cryptobars-1
 */
export async function fetchCryptoBars(
  keys: AlpacaKeys | null,
  pairs: readonly string[],
  timeframe: string,
  start: Date,
): Promise<Record<string, AlpacaBar[]>> {
  const out: Record<string, AlpacaBar[]> = {};
  let page: string | undefined;
  for (let i = 0; i < 10; i++) {
    const q = new URLSearchParams({
      symbols: pairs.join(","),
      timeframe,
      start: start.toISOString(),
      limit: "10000",
      sort: "asc",
    });
    if (page) q.set("page_token", page);
    const url = `${DATA}/v1beta3/crypto/us/bars?${q}`;
    const body = keys
      ? await get<{ bars?: Record<string, AlpacaBar[]>; next_page_token?: string | null }>(
          keys,
          url,
        )
      : ((await (
          await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) })
        ).json()) as { bars?: Record<string, AlpacaBar[]>; next_page_token?: string | null });
    for (const [s, list] of Object.entries(body.bars ?? {})) (out[s] ??= []).push(...list);
    page = body.next_page_token ?? undefined;
    if (!page) break;
  }
  return out;
}

/** The exchange calendar (holidays and half days) for a range of dates. */
export async function fetchCalendar(
  keys: AlpacaKeys,
  start: string,
  end: string,
): Promise<TradingDay[]> {
  const q = new URLSearchParams({ start, end });
  const rows = await get<{ date: string; open: string; close: string }[]>(
    keys,
    `${TRADING}/v2/calendar?${q}`,
  );
  return rows
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date))
    .map((r) => ({ date: r.date, open: r.open.slice(0, 5), close: r.close.slice(0, 5) }));
}

type StreamMsg =
  | { T: "success"; msg: string }
  | { T: "error"; code: number; msg: string }
  | { T: "subscription"; trades?: string[] }
  | { T: "t"; S: string; p: number; t: string };

/**
 * Alpaca's live trade stream. Connects, signs in, subscribes, and reconnects
 * with a growing wait if the connection drops. Only one connection is allowed
 * on the free plan, so a second copy of the app gets a clear error instead.
 */
export class AlpacaStream {
  private ws: WebSocket | null = null;
  private wanted: string[] = [];
  private subscribed = new Set<string>();
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private authed = false;
  state: StreamState = "off";
  problem: string | null = null;
  lastMessageAt = 0;

  constructor(
    private readonly keys: AlpacaKeys,
    private readonly onTrade: (t: LiveTrade) => void,
    private readonly onState: () => void,
  ) {}

  setSymbols(symbols: readonly string[]) {
    this.wanted = symbols.slice(0, ALPACA_STREAM_LIMIT);
    if (!this.wanted.length) return this.stop();
    if (this.stopped) {
      this.stopped = false;
      this.connect();
    } else if (this.authed) this.syncSubscriptions();
  }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const ws = this.ws;
    this.ws = null;
    this.authed = false;
    this.subscribed.clear();
    try {
      ws?.close();
    } catch {
      /* already closed */
    }
    this.set("off", null);
  }

  /** Drop the connection and dial again (used when it has gone quiet). */
  restart() {
    if (this.stopped) return;
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
    this.authed = false;
    this.subscribed.clear();
    this.connect();
  }

  private set(state: StreamState, problem: string | null) {
    if (state === this.state && problem === this.problem) return;
    this.state = state;
    this.problem = problem;
    this.onState();
  }

  private connect() {
    if (this.stopped) return;
    this.set("connecting", this.problem);
    let ws: WebSocket;
    try {
      ws = new WebSocket(STREAM);
    } catch (e) {
      this.scheduleRetry(
        e instanceof Error ? e.message : "Couldn't open the live price connection.",
      );
      return;
    }
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      if (this.ws !== ws) return;
      this.lastMessageAt = Date.now();
      let msgs: StreamMsg[];
      try {
        msgs = JSON.parse(String(ev.data)) as StreamMsg[];
      } catch {
        return;
      }
      for (const m of Array.isArray(msgs) ? msgs : [msgs]) this.handle(ws, m);
    });
    ws.addEventListener("close", () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.authed = false;
      this.subscribed.clear();
      if (!this.stopped) this.scheduleRetry(this.problem);
    });
    ws.addEventListener("error", () => {
      /* "close" follows and handles the retry */
    });
  }

  private handle(ws: WebSocket, m: StreamMsg) {
    switch (m.T) {
      case "success":
        if (m.msg === "connected") {
          ws.send(
            JSON.stringify({ action: "auth", key: this.keys.keyId, secret: this.keys.secretKey }),
          );
        } else if (m.msg === "authenticated") {
          this.authed = true;
          this.retries = 0;
          this.set("connected", null);
          this.syncSubscriptions();
        }
        return;
      case "error": {
        const why =
          m.code === 406
            ? "Alpaca allows one live connection per free account, and another copy of the app is using it. Prices refresh every 15 seconds instead."
            : m.code === 402 || m.code === 401
              ? "Alpaca didn't accept the API keys for live prices. Check ALPACA_API_KEY_ID and ALPACA_API_SECRET_KEY."
              : m.code === 405
                ? "Too many tickers for Alpaca's free live feed (30 at most)."
                : `Alpaca live prices: ${m.msg}`;
        this.problem = why;
        if (m.code === 406 || m.code === 402 || m.code === 401) {
          // Waiting a while before trying again; hammering won't help.
          this.retries = Math.max(this.retries, 6);
          try {
            ws.close();
          } catch {
            /* ignore */
          }
        }
        this.set("error", why);
        return;
      }
      case "subscription":
        this.subscribed = new Set(m.trades ?? []);
        return;
      case "t": {
        const time = Date.parse(m.t);
        if (Number.isFinite(time) && m.p > 0) this.onTrade({ symbol: m.S, price: m.p, time });
        return;
      }
    }
  }

  private syncSubscriptions() {
    const ws = this.ws;
    if (!ws || !this.authed || ws.readyState !== WebSocket.OPEN) return;
    const want = new Set(this.wanted);
    const add = this.wanted.filter((s) => !this.subscribed.has(s));
    const drop = [...this.subscribed].filter((s) => !want.has(s));
    if (drop.length) ws.send(JSON.stringify({ action: "unsubscribe", trades: drop }));
    if (add.length) ws.send(JSON.stringify({ action: "subscribe", trades: add }));
    for (const s of drop) this.subscribed.delete(s);
    for (const s of add) this.subscribed.add(s);
  }

  private scheduleRetry(problem: string | null) {
    if (this.stopped || this.retryTimer) return;
    const wait = Math.min(120_000, 1000 * 2 ** this.retries) + Math.random() * 500;
    this.retries++;
    this.set(problem ? "error" : "connecting", problem);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, wait);
  }
}
