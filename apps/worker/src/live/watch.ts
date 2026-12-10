import type { Db } from "mongodb";
import {
  activeLiveAlerts,
  addAlertEvent,
  alertSpec,
  fireLiveAlert,
  getDesk,
  getStrategyVersion,
  latestDailySignals,
  listDayTrades,
  listHoldings,
  setAlertSide,
  toDayTrade,
} from "@strategy-lab/db";
import { runBacktest, signalRows } from "@strategy-lab/engine";
import {
  checkLiveAlert,
  dayPnl,
  lossLimitState,
  marketStatus,
  nyClock,
  relativeVolume,
  sessionFraction,
  type LiveCheck,
  type MarketStatus,
} from "@strategy-lab/shared";
import { AlpacaClient, type AlpacaKeys, type AlpacaSnapshot } from "../data/alpaca";
import { loadFor } from "../daily";

const CHECK_MS = 30_000;
const RULES_MS = 10 * 60_000;

const usd = (x: number) =>
  `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Turns an Alpaca snapshot into what the alert checker needs. Only today's
 * numbers count: if the stock hasn't traded today, there's nothing to check.
 * The last minute's high and low count only if that minute is recent, so a
 * spike between two checks isn't missed but an old one doesn't fire late.
 */
export function snapshotToCheck(
  snap: AlpacaSnapshot | undefined,
  today: string,
  nowMs: number,
  avgVolume: number | null,
  fraction: number,
): LiveCheck | null {
  const daily = snap?.dailyBar;
  const trade = snap?.latestTrade;
  if (!daily || !trade || !(trade.p > 0)) return null;
  if (nyClock(Date.parse(daily.t)).date !== today) return null;
  const minute = snap.minuteBar;
  const recent = minute && nowMs - Date.parse(minute.t) < 3 * 60_000;
  return {
    price: trade.p,
    prevClose: snap.prevDailyBar?.c && snap.prevDailyBar.c > 0 ? snap.prevDailyBar.c : null,
    minuteHigh: recent ? minute.h : null,
    minuteLow: recent ? minute.l : null,
    vwap: daily.vw ?? null,
    relVolume: relativeVolume(daily.v, avgVolume, fraction),
  };
}

/** Plain words for what set an alert off. */
export function firedDetail(kind: string, c: LiveCheck, value: number | undefined): string {
  const at = `It was ${usd(c.price)} at ${new Date().toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
  })} New York time`;
  switch (kind) {
    case "move":
      return `${at}, ${value != null && value >= 0 ? "up" : "down"} ${(Math.abs(value ?? 0) * 100).toFixed(1)}% on the day.`;
    case "vwap":
      return `${at}; today's VWAP (average price paid) is ${usd(value ?? 0)}.`;
    case "volume":
      return `${at}, trading ${(value ?? 0).toFixed(1)}× its normal volume for this time of day.`;
    default:
      return `${at}.`;
  }
}

/**
 * Live alerts, the daily loss limit and mid-day rule heads-ups. Runs inside
 * the worker, so it works whether or not a window is open. Uses Alpaca's
 * snapshot endpoint (plain web requests), not the live stream, so it never
 * competes with the price ticker for the free plan's one stream connection.
 */
export class LiveWatcher {
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private lastRulesAt = 0;
  private avgVolume = new Map<string, number>();
  private avgVolumeDay = "";
  private readonly client: AlpacaClient;

  constructor(
    private readonly db: Db,
    keys: AlpacaKeys,
    private readonly log: (msg: string) => void = (m) => console.log(`[live] ${m}`),
  ) {
    this.client = new AlpacaClient(keys);
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), CHECK_MS);
    void this.tick();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(now = new Date()): Promise<void> {
    if (this.busy) return;
    const m = marketStatus(now.getTime(), null);
    if (m.phase !== "open") return;
    this.busy = true;
    try {
      await this.checkAlertsAndLimit(m, now);
      if (now.getTime() - this.lastRulesAt >= RULES_MS) {
        this.lastRulesAt = now.getTime();
        await this.ruleHeadsUps(m, now);
      }
    } catch (e) {
      this.log(`check failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.busy = false;
    }
  }

  private async loadAvgVolume(symbols: string[], today: string) {
    if (this.avgVolumeDay !== today) {
      this.avgVolume.clear();
      this.avgVolumeDay = today;
    }
    const missing = symbols.filter((s) => !this.avgVolume.has(s));
    if (!missing.length) return;
    const start = new Date(Date.parse(`${today}T12:00:00Z`) - 40 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const end = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    try {
      const bars = await this.client.dailyBars(missing, start, end, "raw", "iex");
      for (const s of missing) {
        const last = (bars[s] ?? []).slice(-20);
        this.avgVolume.set(
          s,
          last.length >= 5 ? last.reduce((a, b) => a + b.v, 0) / last.length : 0,
        );
      }
    } catch (e) {
      this.log(`average volume failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async checkAlertsAndLimit(m: MarketStatus, now: Date) {
    const today = m.sessionDay.date;
    const [alerts, desk] = await Promise.all([activeLiveAlerts(this.db), getDesk(this.db)]);
    const trades = desk.lossLimit > 0 ? await listDayTrades(this.db, today) : [];
    const holdings =
      desk.lossLimit > 0 && desk.lossLimitIncludesHoldings ? await listHoldings(this.db) : [];
    const symbols = [
      ...new Set([
        ...alerts.map((a) => a.symbol),
        ...trades.map((t) => t.symbol),
        ...holdings.map((h) => h.symbol),
      ]),
    ];
    if (!symbols.length) return;
    const snaps = await this.client.snapshots(symbols);
    const fraction = sessionFraction(now.getTime(), m.sessionDay);
    const volumeSymbols = alerts.filter((a) => a.kind === "volume").map((a) => a.symbol);
    if (volumeSymbols.length) await this.loadAvgVolume([...new Set(volumeSymbols)], today);

    for (const a of alerts) {
      const check = snapshotToCheck(
        snaps[a.symbol],
        today,
        now.getTime(),
        this.avgVolume.get(a.symbol) || null,
        fraction,
      );
      if (!check) continue;
      const r = checkLiveAlert(alertSpec(a), check, a.lastSide ?? null);
      if (r.side && r.side !== a.lastSide) await setAlertSide(this.db, a._id, r.side);
      if (!r.hit) continue;
      const fired = await fireLiveAlert(
        this.db,
        a,
        check.price,
        firedDetail(a.kind ?? "price", check, r.value),
        now,
      );
      if (fired) this.log(`alert fired: ${a.symbol} ${a.kind ?? "price"} ${a.direction}`);
    }

    if (desk.lossLimit > 0 && (trades.length || holdings.length)) {
      const prices: Record<string, number> = {};
      for (const s of symbols) {
        const p = snaps[s]?.latestTrade?.p;
        if (p && p > 0) prices[s] = p;
      }
      let pnl = dayPnl(trades.map(toDayTrade), prices).total;
      for (const h of holdings) {
        const snap = snaps[h.symbol];
        const prev = snap?.prevDailyBar?.c;
        const price = prices[h.symbol];
        if (snap?.dailyBar && nyClock(Date.parse(snap.dailyBar.t)).date === today && prev && price)
          pnl += h.shares * (price - prev);
      }
      const st = lossLimitState(pnl, desk.lossLimit);
      if (st.level !== "ok") {
        const hit = st.level === "hit";
        await addAlertEvent(this.db, {
          kind: "loss-limit",
          title: hit
            ? `Daily loss limit reached: down ${usd(-pnl)} today`
            : `Getting close to your daily loss limit: down ${usd(-pnl)}`,
          body: hit
            ? `You set ${usd(desk.lossLimit)} as the most you'd lose in a day. The pro habit is to stop trading for today and come back fresh tomorrow.`
            : `That's ${Math.round(st.used * 100)}% of your ${usd(desk.lossLimit)} limit. ${usd(st.left)} to go before the limit.`,
          href: "/desk",
          dedupeKey: `loss:${hit ? "hit" : "warn"}:${today}`,
          at: now,
        });
      }
    }
  }

  /**
   * "If today closed at this price, your rule would say buy." Replays each
   * strategy you follow with today's live price as a stand-in for the close,
   * and says so when the answer differs from last night's.
   */
  private async ruleHeadsUps(m: MarketStatus, now: Date) {
    const desk = await getDesk(this.db);
    if (!desk.ruleHeadsUps) return;
    const today = m.sessionDay.date;
    for (const { follow, latest } of await latestDailySignals(this.db)) {
      try {
        const version = await getStrategyVersion(this.db, follow.strategyVersionId);
        if (!version) continue;
        const spec = version.spec;
        if (spec.universe.type !== "symbols") continue;
        const symbols: string[] = [...new Set(spec.universe.symbols)].slice(0, 100);
        const { bars, actions, first } = await loadFor(this.db, spec, now);
        if (!first) continue;
        const snaps = await this.client.snapshots(symbols);
        let added = 0;
        for (const s of symbols) {
          const snap = snaps[s];
          const d = snap?.dailyBar;
          const p = snap?.latestTrade?.p;
          const list = bars[s];
          if (!d || !p || !list?.length || nyClock(Date.parse(d.t)).date !== today) continue;
          if (list.at(-1)!.date >= today) continue;
          // Volume from the free feed is only IEX's share, so keep the last full day's.
          list.push({
            date: today,
            o: d.o,
            h: Math.max(d.h, p),
            l: Math.min(d.l, p),
            c: p,
            v: list.at(-1)!.v,
          });
          added++;
        }
        if (!added) continue;
        const result = runBacktest({
          spec,
          bars,
          actions,
          range: { start: first, end: today },
          forward: true,
        });
        if (result.endState?.asOf !== today) continue;
        const before = new Map((latest?.rows ?? []).map((r) => [r.symbol, r.action]));
        for (const row of signalRows(spec, result)) {
          if (row.action !== "buy" && row.action !== "sell") continue;
          if (before.get(row.symbol) === row.action) continue;
          const price = snaps[row.symbol]?.latestTrade?.p;
          await addAlertEvent(this.db, {
            kind: "rule",
            symbol: row.symbol,
            title: `Heads-up: "${follow.name}" would ${row.action} ${row.symbol} if it closed now`,
            body: `At ${price ? usd(price) : "today's price"}, the rules would say ${row.action} at tomorrow's open. Nothing is final until the 4 PM close; the evening update gives the real answer.`,
            href: "/today",
            dedupeKey: `rule:${follow._id.toHexString()}:${row.symbol}:${today}:${row.action}`,
            at: now,
          });
        }
      } catch (e) {
        this.log(
          `rule heads-up for "${follow.name}" failed: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }
}
