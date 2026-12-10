import "server-only";
import {
  addDays,
  applyTrade,
  dropStaleExtended,
  marketStatus,
  mergeQuote,
  nextOpenAt,
  nyClock,
  nyTimeToMs,
  quoteFromClose,
  quoteFromSnapshot,
  withOfficialClose,
  withSparkBars,
  emptyQuote,
  tradingDayOn,
  type LiveFeedStatus,
  type LiveMessage,
  type LiveQuote,
  type MarketStatus,
  type QuoteSource,
  type LiveTrade,
  type TradingDay,
} from "@strategy-lab/shared";
import { latestPrices } from "@/lib/holdings";
import {
  ALPACA_STREAM_LIMIT,
  AlpacaStream,
  alpacaKeys,
  fetchCalendar,
  fetchFiveMinuteBars,
  fetchSnapshots,
  type AlpacaKeys,
} from "./alpaca";
import { FinnhubStream, fetchFinnhubQuote, finnhubKey } from "./finnhub";

/**
 * The ticker's live price hub: one per server process, shared by every open
 * window. It runs only while someone is watching (plus a minute's grace), and
 * only streams while there's trading (4 AM to 8 PM New York time on market days).
 *
 * Speed comes from the live streams; correctness from a REST snapshot every
 * minute (every 15 seconds when no stream is up), 5-minute bars for the mini
 * charts, and the official close from the nightly download once it lands.
 */

type Send = (msg: LiveMessage) => void;
interface Subscriber {
  symbols: Set<string>;
  send: Send;
}
interface Official {
  date: string;
  close: number;
  dayChange: number | null;
}

const TICK_MS = 5_000;
const FLUSH_MS = 350;
const LINGER_MS = 60_000;
const MAX_SYMBOLS = 60;
const POLL_STREAMING_MS = 60_000;
const POLL_FALLBACK_MS = 15_000;
const POLL_CLOSED_MS = 10 * 60_000;
const FINNHUB_POLL_MS = 90_000;
const BARS_MS = 2 * 60_000;
const RETRY_MS = 30_000;
const OFFICIAL_MS = 10 * 60_000;
/** Reconnect if a connected stream has said nothing for this long during the session. */
const QUIET_MS = 3 * 60_000;

class LiveHub {
  private subs = new Set<Subscriber>();
  private symbols: string[] = [];
  private quotes = new Map<string, LiveQuote>();
  private official = new Map<string, Official>();
  private calendar: TradingDay[] | null = null;
  private calendarCheckedAt = 0;
  private calendarFor = "";
  private alpaca: AlpacaStream | null = null;
  private finnhub: FinnhubStream | null = null;
  private dirty = new Set<string>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lingerTimer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private busy = false;
  private lastSnapshotAt = 0;
  private lastBarsAt = 0;
  private barsDay = "";
  private lastOfficialAt = 0;
  private lastFinnhubPollAt = 0;
  private restProblem: string | null = null;
  private lastStatus = "";
  private readonly alpacaKeys: AlpacaKeys | null = alpacaKeys();
  private readonly finnhubKey: string | null = finnhubKey();

  subscribe(symbols: readonly string[], send: Send): () => void {
    const sub: Subscriber = { symbols: new Set(symbols), send };
    this.subs.add(sub);
    if (this.lingerTimer) clearTimeout(this.lingerTimer);
    this.lingerTimer = null;
    const added = this.recomputeSymbols();
    send({
      type: "init",
      quotes: [...sub.symbols].map((s) => this.quotes.get(s)).filter((q): q is LiveQuote => !!q),
      status: this.status(),
    });
    this.start();
    if (added) void this.tick(true);
    return () => {
      this.subs.delete(sub);
      this.recomputeSymbols();
      if (!this.subs.size) {
        this.lingerTimer = setTimeout(() => this.stop(), LINGER_MS);
      }
    };
  }

  private recomputeSymbols(): boolean {
    const all = new Set<string>();
    for (const s of this.subs) for (const x of s.symbols) all.add(x);
    const next = [...all].slice(0, MAX_SYMBOLS);
    const added = next.some((s) => !this.symbols.includes(s));
    this.symbols = next;
    for (const s of this.quotes.keys()) if (!all.has(s)) this.quotes.delete(s);
    if (this.running) this.syncStreams(this.market());
    return added;
  }

  private start() {
    if (this.running) return;
    this.running = true;
    this.tickTimer = setInterval(() => void this.tick(false), TICK_MS);
    void this.tick(true);
  }

  private stop() {
    this.running = false;
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    this.alpaca?.stop();
    this.finnhub?.stop();
    this.lastSnapshotAt = 0;
    this.lastBarsAt = 0;
    this.lastOfficialAt = 0;
  }

  private market(now = Date.now()): MarketStatus {
    return marketStatus(now, this.calendar);
  }

  status(): LiveFeedStatus {
    const now = Date.now();
    const m = this.market(now);
    const streaming =
      m.phase !== "closed" &&
      (this.alpaca?.state === "connected" || this.finnhub?.state === "connected");
    const anyKey = Boolean(this.alpacaKeys || this.finnhubKey);
    const mode = streaming ? "live" : anyKey ? "polling" : "close";
    return {
      phase: m.phase,
      sessionDay: m.sessionDay.date,
      nextChangeAt: m.nextChangeAt,
      nextChange: m.nextChange,
      nextOpenAt: nextOpenAt(now, this.calendar),
      mode,
      pollSeconds:
        mode === "polling" && m.phase !== "closed"
          ? Math.round((this.alpacaKeys ? POLL_FALLBACK_MS : FINNHUB_POLL_MS) / 1000)
          : null,
      alpaca: this.alpaca?.state ?? "off",
      finnhub: this.finnhub?.state ?? "off",
      problem: this.alpaca?.problem ?? this.finnhub?.problem ?? this.restProblem,
      noKeys: !anyKey,
    };
  }

  private broadcastStatus(force = false) {
    const status = this.status();
    const json = JSON.stringify(status);
    if (!force && json === this.lastStatus) return;
    this.lastStatus = json;
    for (const s of this.subs) s.send({ type: "status", status });
  }

  private setQuote(q: LiveQuote) {
    const old = this.quotes.get(q.symbol);
    if (old === q) return;
    this.quotes.set(q.symbol, q);
    this.dirty.add(q.symbol);
    if (!this.flushTimer) this.flushTimer = setTimeout(() => this.flush(), FLUSH_MS);
  }

  private flush() {
    this.flushTimer = null;
    if (!this.dirty.size) return;
    const changed = [...this.dirty];
    this.dirty.clear();
    for (const sub of this.subs) {
      const quotes = changed
        .filter((s) => sub.symbols.has(s))
        .map((s) => this.quotes.get(s))
        .filter((q): q is LiveQuote => !!q);
      if (quotes.length) sub.send({ type: "quotes", quotes });
    }
  }

  private onTrade(t: LiveTrade, source: QuoteSource) {
    const q = this.quotes.get(t.symbol);
    if (!q) return; // Wait for the first snapshot to know the previous close.
    const next = applyTrade(q, t, this.calendar, source);
    if (next !== q) this.setQuote(next);
  }

  private syncStreams(m: MarketStatus) {
    const trading = m.phase !== "closed" && this.symbols.length > 0;
    if (this.alpacaKeys) {
      this.alpaca ??= new AlpacaStream(
        this.alpacaKeys,
        (t) => this.onTrade(t, "alpaca"),
        () => this.broadcastStatus(),
      );
      if (trading) this.alpaca.setSymbols(this.symbols.slice(0, ALPACA_STREAM_LIMIT));
      else this.alpaca.stop();
    }
    if (this.finnhubKey) {
      this.finnhub ??= new FinnhubStream(
        this.finnhubKey,
        (t) => this.onTrade(t, "finnhub"),
        () => this.broadcastStatus(),
      );
      // Finnhub covers whatever Alpaca can't: tickers past its 30, or all of them if it's down.
      const alpacaOk = this.alpaca != null && this.alpaca.state !== "error";
      const rest = alpacaOk ? this.symbols.slice(ALPACA_STREAM_LIMIT) : this.symbols;
      if (trading && rest.length) this.finnhub.setSymbols(rest);
      else this.finnhub.stop();
    }
  }

  private async tick(force: boolean) {
    if (this.busy || !this.running) return;
    this.busy = true;
    try {
      await this.refreshCalendar();
      const now = Date.now();
      const m = this.market(now);
      this.syncStreams(m);
      this.watchdog(m, now);

      const missing = this.symbols.some((s) => !this.quotes.has(s));
      const dayRolled = this.symbols.some((s) => {
        const q = this.quotes.get(s);
        return q != null && q.day < m.sessionDay.date && m.phase !== "pre";
      });

      const sinceOfficial = now - this.lastOfficialAt;
      if (force || (missing && sinceOfficial > RETRY_MS) || sinceOfficial > OFFICIAL_MS)
        await this.refreshOfficial(m);

      const streaming = this.alpaca?.state === "connected" || this.finnhub?.state === "connected";
      const every =
        m.phase === "closed" ? POLL_CLOSED_MS : streaming ? POLL_STREAMING_MS : POLL_FALLBACK_MS;
      if (this.alpacaKeys) {
        // After a failure, wait a little before asking again instead of every tick.
        const sinceSnap = now - this.lastSnapshotAt;
        if (force || ((missing || dayRolled) && sinceSnap > RETRY_MS) || sinceSnap > every)
          await this.refreshSnapshots(m);
        const sinceBars = now - this.lastBarsAt;
        const barsDue =
          (this.barsDay !== m.sessionDay.date && sinceBars > RETRY_MS) ||
          ((m.phase === "open" || m.phase === "after") && sinceBars > BARS_MS);
        if (force || barsDue) await this.refreshBars(m);
      } else if (this.finnhubKey) {
        const fEvery = m.phase === "closed" ? POLL_CLOSED_MS : FINNHUB_POLL_MS;
        const sincePoll = now - this.lastFinnhubPollAt;
        if (force || (missing && sincePoll > RETRY_MS) || sincePoll > fEvery)
          await this.pollFinnhub(m);
      }

      for (const s of this.symbols) {
        const q = this.quotes.get(s);
        if (q) this.setQuote(dropStaleExtended(q, m));
      }
      this.broadcastStatus();
    } catch (e) {
      console.error("[ticker] live price update failed:", e);
    } finally {
      this.busy = false;
    }
  }

  private watchdog(m: MarketStatus, now: number) {
    if (m.phase !== "open") return;
    for (const s of [this.alpaca, this.finnhub]) {
      if (s?.state === "connected" && s.lastMessageAt && now - s.lastMessageAt > QUIET_MS) {
        s.lastMessageAt = now;
        s.restart();
      }
    }
  }

  private async refreshCalendar() {
    const today = nyClock(Date.now()).date;
    if (!this.alpacaKeys || this.calendarFor === today) return;
    if (Date.now() - this.calendarCheckedAt < 10 * 60_000) return;
    this.calendarCheckedAt = Date.now();
    try {
      const cal = await fetchCalendar(this.alpacaKeys, addDays(today, -21), addDays(today, 21));
      if (cal.length) {
        this.calendar = cal;
        this.calendarFor = today;
      }
    } catch {
      // The built-in holiday list covers it.
    }
  }

  private async refreshOfficial(m: MarketStatus) {
    this.lastOfficialAt = Date.now();
    let prices: Map<string, Official>;
    try {
      prices = await latestPrices(this.symbols);
    } catch {
      return;
    }
    for (const [s, p] of prices) this.official.set(s, p);
    for (const s of this.symbols) {
      const p = this.official.get(s);
      const q = this.quotes.get(s);
      if (q) this.setQuote(withOfficialClose(q, p, m));
      else if (p && !this.alpacaKeys && !this.finnhubKey) this.setQuote(quoteFromClose(s, p));
    }
  }

  private async refreshSnapshots(m: MarketStatus) {
    this.lastSnapshotAt = Date.now();
    const keys = this.alpacaKeys!;
    try {
      const snaps: Record<string, Parameters<typeof quoteFromSnapshot>[1]> = {};
      for (let i = 0; i < this.symbols.length; i += 50)
        Object.assign(snaps, await fetchSnapshots(keys, this.symbols.slice(i, i + 50)));
      for (const s of this.symbols) {
        const snap = snaps[s];
        const fresh = snap ? quoteFromSnapshot(s, snap, m, this.calendar) : null;
        if (!fresh) {
          // No IEX data (rare: a thinly traded stock): the stored close still shows.
          const p = this.official.get(s);
          if (!this.quotes.has(s) && p) this.setQuote(quoteFromClose(s, p));
          continue;
        }
        const merged = withOfficialClose(
          mergeQuote(this.quotes.get(s), fresh),
          this.official.get(s),
          m,
        );
        this.setQuote(merged);
      }
      this.restProblem = null;
    } catch (e) {
      this.restProblem =
        "Couldn't reach Alpaca for prices just now; showing the last prices we have. It keeps trying.";
      for (const s of this.symbols) {
        const p = this.official.get(s);
        if (!this.quotes.has(s) && p) this.setQuote(quoteFromClose(s, p));
      }
      console.warn("[ticker] snapshot failed:", e instanceof Error ? e.message : e);
    }
  }

  private async refreshBars(m: MarketStatus) {
    this.lastBarsAt = Date.now();
    const day = m.sessionDay;
    try {
      const bars = await fetchFiveMinuteBars(
        this.alpacaKeys!,
        this.symbols,
        new Date(nyTimeToMs(day.date, day.open)),
      );
      for (const s of this.symbols) {
        const q = this.quotes.get(s);
        if (q && q.day === day.date && bars[s]?.length)
          this.setQuote(withSparkBars(q, bars[s]!, this.calendar));
      }
      this.barsDay = day.date;
    } catch (e) {
      console.warn("[ticker] intraday bars failed:", e instanceof Error ? e.message : e);
    }
  }

  /** Without Alpaca keys: Finnhub's quote, one call per ticker, gently spaced. */
  private async pollFinnhub(m: MarketStatus) {
    this.lastFinnhubPollAt = Date.now();
    const key = this.finnhubKey!;
    for (const s of this.symbols) {
      if (!this.running) return;
      try {
        const r = await fetchFinnhubQuote(key, s);
        if (r) {
          const ms = r.t * 1000;
          const day = tradingDayOn(nyClock(ms).date, this.calendar) ?? m.sessionDay;
          const base = { ...emptyQuote(s, day), spark: [], prevClose: r.pc > 0 ? r.pc : null };
          const price = r.c;
          const fresh: LiveQuote = {
            ...base,
            price,
            change: base.prevClose ? price - base.prevClose : null,
            changePct: base.prevClose ? price / base.prevClose - 1 : null,
            time: ms,
            source: "finnhub",
          };
          this.setQuote(
            withOfficialClose(mergeQuote(this.quotes.get(s), fresh), this.official.get(s), m),
          );
        }
      } catch {
        /* next ticker */
      }
      await new Promise((r) => setTimeout(r, 1100)); // Free plan: 60 calls a minute.
    }
  }
}

const g = globalThis as unknown as { __strategyLabLiveHub?: LiveHub };

/** The one hub for this server process (kept across hot reloads in development). */
export function liveHub(): LiveHub {
  return (g.__strategyLabLiveHub ??= new LiveHub());
}
