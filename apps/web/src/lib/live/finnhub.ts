import "server-only";
import type { StreamState, LiveTrade } from "@strategy-lab/shared";

/**
 * Finnhub's free plan: a live US trade stream (up to 50 symbols) and a
 * once-a-call quote. Used for tickers Alpaca's free stream can't cover, or for
 * everything if Alpaca isn't available. https://finnhub.io/docs/api/websocket-trades
 */

/** The free plan streams up to 50 symbols. */
export const FINNHUB_STREAM_LIMIT = 50;

export function finnhubKey(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.FINNHUB_API_KEY?.trim() || null;
}

/** Current price and previous close. https://finnhub.io/docs/api/quote */
export async function fetchFinnhubQuote(
  key: string,
  symbol: string,
): Promise<{ c: number; pc: number; t: number } | null> {
  const q = new URLSearchParams({ symbol, token: key });
  const res = await fetch(`https://finnhub.io/api/v1/quote?${q}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const b = (await res.json()) as { c?: number; pc?: number; t?: number };
  return b.c && b.c > 0 && b.t ? { c: b.c, pc: b.pc ?? 0, t: b.t } : null;
}

export interface FinnhubEarningsRow {
  symbol?: string;
  date?: string;
  hour?: string;
  epsActual?: number | null;
  epsEstimate?: number | null;
  revenueActual?: number | null;
  revenueEstimate?: number | null;
  quarter?: number;
  year?: number;
}

/**
 * Every company reporting between two dates, with results once they're out.
 * https://finnhub.io/docs/api/earnings-calendar
 */
export async function fetchEarningsCalendar(
  key: string,
  from: string,
  to: string,
): Promise<FinnhubEarningsRow[]> {
  const q = new URLSearchParams({ from, to, token: key });
  const res = await fetch(`https://finnhub.io/api/v1/calendar/earnings?${q}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401 || res.status === 403)
    throw new Error("Finnhub refused the key (check FINNHUB_API_KEY)");
  if (!res.ok) throw new Error(`Finnhub earnings: HTTP ${res.status}`);
  const body = (await res.json()) as { earningsCalendar?: FinnhubEarningsRow[] };
  return body.earningsCalendar ?? [];
}

type Msg =
  | { type: "trade"; data: { s: string; p: number; t: number }[] }
  | { type: "ping" }
  | { type: "error"; msg: string };

export class FinnhubStream {
  private ws: WebSocket | null = null;
  private wanted: string[] = [];
  private subscribed = new Set<string>();
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  state: StreamState = "off";
  problem: string | null = null;
  lastMessageAt = 0;

  constructor(
    private readonly key: string,
    private readonly onTrade: (t: LiveTrade) => void,
    private readonly onState: () => void,
  ) {}

  setSymbols(symbols: readonly string[]) {
    this.wanted = symbols.slice(0, FINNHUB_STREAM_LIMIT);
    if (!this.wanted.length) return this.stop();
    if (this.stopped) {
      this.stopped = false;
      this.connect();
    } else this.sync();
  }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const ws = this.ws;
    this.ws = null;
    this.subscribed.clear();
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
    this.set("off", null);
  }

  restart() {
    if (this.stopped) return;
    const ws = this.ws;
    this.ws = null;
    this.subscribed.clear();
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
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
      ws = new WebSocket(`wss://ws.finnhub.io?token=${encodeURIComponent(this.key)}`);
    } catch {
      this.retry("Couldn't open Finnhub's live price connection.");
      return;
    }
    this.ws = ws;
    ws.addEventListener("open", () => {
      if (this.ws !== ws) return;
      this.retries = 0;
      this.set("connected", null);
      this.sync();
    });
    ws.addEventListener("message", (ev) => {
      if (this.ws !== ws) return;
      this.lastMessageAt = Date.now();
      let m: Msg;
      try {
        m = JSON.parse(String(ev.data)) as Msg;
      } catch {
        return;
      }
      if (m.type === "trade") {
        for (const d of m.data ?? [])
          if (d.p > 0 && d.t > 0) this.onTrade({ symbol: d.s, price: d.p, time: d.t });
      } else if (m.type === "error") {
        this.set("error", `Finnhub live prices: ${m.msg}`);
      }
    });
    ws.addEventListener("close", (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.subscribed.clear();
      if (this.stopped) return;
      // 1008 / 4xx-style closes are usually a bad key or a second connection.
      this.retry(
        ev.code === 1008
          ? "Finnhub closed the live connection (check FINNHUB_API_KEY, and that only one copy of the app is running)."
          : this.problem,
      );
    });
  }

  private sync() {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const want = new Set(this.wanted);
    for (const s of [...this.subscribed])
      if (!want.has(s)) {
        ws.send(JSON.stringify({ type: "unsubscribe", symbol: s }));
        this.subscribed.delete(s);
      }
    for (const s of this.wanted)
      if (!this.subscribed.has(s)) {
        ws.send(JSON.stringify({ type: "subscribe", symbol: s }));
        this.subscribed.add(s);
      }
  }

  private retry(problem: string | null) {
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
