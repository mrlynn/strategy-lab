import type { Db } from "mongodb";
import {
  getNewsRollup,
  getNewsSymbol,
  getSecCompany,
  listNews,
  listPoliticianTrades,
  newsItemsCollection,
  newsToAnalyze,
  saveNewsAnalysis,
  saveNewsAnalysisError,
  saveNewsRollup,
  saveSecCompanies,
  secCompaniesUpdatedAt,
  setNewsStatus,
  updateNewsSymbol,
  upsertNewsItems,
  getStockProfile,
  getSymbolInfo,
} from "@strategy-lab/db";
import type { AdjustedSeries } from "@strategy-lab/engine";
import {
  NEWS_PROMPT_VERSION,
  ROLLUP_PROMPT_VERSION,
  newsReaction,
  type NewsItem,
  type NewsReaction,
} from "@strategy-lab/shared";
import { loadAdjustedBatch } from "../research";
import { analyzeItem, rollUp } from "./analyze";
import { pickModel } from "./ollama";
import {
  filingToItem,
  recentFilings,
  type AlpacaNews,
  type FetchedItem,
  type FinnhubNews,
  type SecClient,
} from "./sources";

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export interface NewsSources {
  alpaca?: AlpacaNews;
  finnhub?: FinnhubNews;
  sec?: SecClient;
}

export interface RefreshNewsOptions extends NewsSources {
  symbols: readonly string[];
  deep?: boolean;
  reanalyze?: boolean;
  /** Settings: fetch only, don't have the AI read anything. */
  skipAi?: boolean;
  /** Settings: the Ollama model to use (else AI_MODEL, else the best installed). */
  model?: string;
  now?: Date;
  signal?: AbortSignal;
  /** For tests: the language model's HTTP calls. */
  ollamaFetch?: typeof fetch;
  onProgress?: (percent: number, message: string) => Promise<void> | void;
}

export interface RefreshNewsReport {
  symbols: number;
  newItems: number;
  analyzed: number;
  rollups: number;
  model: string | null;
  aiProblem?: string;
  warnings: string[];
}

/** Windows of time around politicians' trades in this stock, newest first (max 6). */
export function politicianWindows(
  trades: readonly { tradeDate: string; type: string }[],
): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  const dates = [...new Set(trades.filter((t) => t.type !== "other").map((t) => t.tradeDate))]
    .sort()
    .reverse();
  for (const d of dates) {
    const t = Date.parse(`${d}T00:00:00Z`);
    const from = isoDay(new Date(t - 45 * DAY));
    const to = isoDay(new Date(t + 7 * DAY));
    const last = out.at(-1);
    if (last && from <= last.from && to >= last.from)
      last.from = from; // overlaps: widen
    else if (!last || to < last.from) out.push({ from, to });
    if (out.length >= 6) break;
  }
  return out;
}

async function fetchSymbol(
  db: Db,
  symbol: string,
  src: NewsSources,
  opts: { deep: boolean; now: Date },
  warnings: string[],
): Promise<number> {
  const { now, deep } = opts;
  const state = await getNewsSymbol(db, symbol);
  const start = deep
    ? new Date(now.getTime() - 365 * DAY)
    : state?.fetchedAt
      ? new Date(Math.max(state.fetchedAt.getTime() - 2 * DAY, now.getTime() - 365 * DAY))
      : new Date(now.getTime() - 120 * DAY);
  const found: FetchedItem[] = [];
  const note = (where: string, err: unknown) =>
    warnings.push(`${symbol} ${where}: ${err instanceof Error ? err.message : String(err)}`);

  if (src.alpaca) {
    try {
      found.push(...(await src.alpaca.news([symbol], isoDay(start), undefined, deep ? 250 : 100)));
      if (deep) {
        // What was in the news in the weeks before politicians traded it.
        const trades = await listPoliticianTrades(db, { symbol, copyableOnly: true, limit: 200 });
        for (const w of politicianWindows(trades)) {
          if (w.from >= isoDay(start)) continue; // already covered
          found.push(...(await src.alpaca.news([symbol], w.from, `${w.to}T23:59:59Z`, 50)));
        }
      }
    } catch (err) {
      note("Alpaca news", err);
    }
  }
  if (src.finnhub) {
    try {
      found.push(...(await src.finnhub.news(symbol, isoDay(start), isoDay(now))));
    } catch (err) {
      note("Finnhub", err);
    }
  }
  let cik = state?.cik;
  let companyName = state?.companyName;
  if (src.sec) {
    try {
      const company = await getSecCompany(db, symbol);
      cik = company?.cik ?? 0;
      companyName = company?.title;
      if (company) {
        const sub = await src.sec.submissions(company.cik);
        if (sub) {
          const since = isoDay(
            new Date(now.getTime() - (deep || !state?.fetchedAt ? 730 : 120) * DAY),
          );
          const filings = recentFilings(sub, since);
          const known = new Set(
            (
              await newsItemsCollection(db)
                .find(
                  { _id: { $in: filings.map((f) => `sec:${f.accession}`) } },
                  { projection: { _id: 1 } },
                )
                .toArray()
            ).map((d) => d._id),
          );
          let reads = 0;
          for (const f of filings) {
            if (known.has(`sec:${f.accession}`)) continue;
            if (reads++ >= (deep ? 80 : 40)) break;
            const item = await filingToItem(
              src.sec,
              { cik: company.cik, ticker: symbol, title: company.title },
              f,
              true,
            );
            if (item) found.push(item);
          }
        }
      }
    } catch (err) {
      note("SEC", err);
    }
  }
  // Keep only items that name this ticker (Alpaca tags each item with every ticker it mentions).
  const mine = found.filter((i) => i.symbols.includes(symbol));
  const added = await upsertNewsItems(db, mine, now);
  await updateNewsSymbol(db, symbol, {
    fetchedAt: now,
    ...(deep ? { deepAt: now } : {}),
    ...(cik != null ? { cik } : {}),
    ...(companyName ? { companyName } : {}),
  });
  return added;
}

const pct = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

/** A few plain price facts the roll-up may quote. */
export function priceFacts(series: AdjustedSeries | undefined): string[] {
  if (!series || series.dates.length < 25) return [];
  const c = series.adj.c;
  const n = c.length;
  const last = c[n - 1]!;
  const ago = (k: number) => (n > k ? last / c[n - 1 - k]! - 1 : null);
  const yearHigh = Math.max(...c.slice(-252));
  const facts = [`Last close ${series.dates[n - 1]}: $${series.raw.c[n - 1]!.toFixed(2)}`];
  const m1 = ago(21);
  const m3 = ago(63);
  const y1 = ago(252);
  if (m1 != null) facts.push(`Change over the last month: ${pct(m1)}`);
  if (m3 != null) facts.push(`Change over the last three months: ${pct(m3)}`);
  if (y1 != null) facts.push(`Change over the last year: ${pct(y1)}`);
  facts.push(`Below its one-year high by: ${pct(last / yearHigh - 1)}`);
  return facts;
}

const reactionOf = (item: NewsItem, series: AdjustedSeries | undefined): NewsReaction | null =>
  series ? newsReaction(item.publishedAt, series.dates, series.adj.c) : null;

async function analyzeSymbol(
  db: Db,
  symbol: string,
  model: string,
  opts: {
    deep: boolean;
    reanalyze: boolean;
    now: Date;
    signal?: AbortSignal;
    ollamaFetch?: typeof fetch;
  },
  warnings: string[],
): Promise<{ analyzed: number; rolled: boolean }> {
  const { now } = opts;
  const series = (await loadAdjustedBatch(db, [symbol], now)).get(symbol);
  const [profile, dir, state] = await Promise.all([
    getStockProfile(db, symbol),
    getSymbolInfo(db, symbol),
    getNewsSymbol(db, symbol),
  ]);
  const name = state?.companyName ?? profile?.name ?? dir?.name;
  const version = opts.reanalyze ? NEWS_PROMPT_VERSION + 1 : NEWS_PROMPT_VERSION;
  const trades = await listPoliticianTrades(db, { symbol, copyableOnly: true, limit: 200 });

  // Newest first; then (on a deep look) what came out before politicians' trades.
  const todo = await newsToAnalyze(db, symbol, {
    since: new Date(now.getTime() - (opts.deep ? 120 : 60) * DAY),
    limit: opts.deep ? 20 : 8,
    promptVersion: version,
  });
  if (opts.deep) {
    for (const w of politicianWindows(trades).slice(0, 3)) {
      const around = await newsToAnalyze(db, symbol, {
        since: new Date(`${w.from}T00:00:00Z`),
        limit: 40,
        promptVersion: version,
      });
      const inWindow = around.filter((i) => isoDay(i.publishedAt) <= w.to).slice(0, 5);
      for (const i of inWindow) if (!todo.some((t) => t._id === i._id)) todo.push(i);
    }
  }
  let analyzed = 0;
  for (const item of todo) {
    if (opts.signal?.aborted) break;
    try {
      const ai = await analyzeItem({
        model,
        item,
        symbols: [{ symbol, ...(name ? { name } : {}) }],
        reaction: reactionOf(item, series),
        ...(opts.signal ? { signal: opts.signal } : {}),
        ...(opts.ollamaFetch ? { fetchImpl: opts.ollamaFetch } : {}),
      });
      // Another stock may already have its own reading of the same item: keep both.
      const prior = item.ai?.impacts.filter((x) => x.symbol !== symbol) ?? [];
      if (prior.length && item.ai?.promptVersion === ai.promptVersion)
        ai.impacts = [...ai.impacts, ...prior];
      await saveNewsAnalysis(db, item._id, ai);
      analyzed++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await saveNewsAnalysisError(db, item._id, msg);
      warnings.push(`${symbol} AI: ${msg.slice(0, 160)}`);
      if (/ECONNREFUSED|fetch failed/.test(msg)) break;
    }
  }

  // The roll-up: the last month of news, or three months when it's quiet.
  let days = 30;
  let recent = await listNews(db, {
    symbols: [symbol],
    from: new Date(now.getTime() - days * DAY),
    limit: 60,
  });
  if (recent.length < 5) {
    days = 90;
    recent = await listNews(db, {
      symbols: [symbol],
      from: new Date(now.getTime() - days * DAY),
      limit: 60,
    });
  }
  const useful = recent
    .filter((i) => i.ai?.aboutTheCompany !== false)
    .filter(
      (i) =>
        i.kind !== "insider" || i.filing?.insider?.some((t) => t.code === "P" || t.code === "S"),
    )
    .slice(0, 20);
  const old = await getNewsRollup(db, symbol);
  const newest = useful[0]?.publishedAt ?? null;
  const fresh =
    old &&
    old.promptVersion === ROLLUP_PROMPT_VERSION &&
    old.itemCount === useful.length &&
    (old.newestItemAt?.getTime() ?? 0) === (newest?.getTime() ?? 0) &&
    analyzed === 0 &&
    !opts.reanalyze;
  if (fresh || !useful.length) return { analyzed, rolled: false };

  const sixMonths = isoDay(new Date(now.getTime() - 183 * DAY));
  const tradeLines = trades
    .filter((t) => t.tradeDate >= sixMonths && (t.type === "buy" || t.type.includes("sell")))
    .slice(0, 12)
    .map(
      (t) =>
        `${t.tradeDate}: ${t.memberName} ${t.type === "buy" ? "bought" : "sold"} ${t.amountText} (made public ${t.disclosedDate})`,
    );
  // Make sure news from before those trades is in the list the AI sees.
  const extra: NewsItem[] = [];
  if (tradeLines.length) {
    for (const w of politicianWindows(trades.filter((t) => t.tradeDate >= sixMonths)).slice(0, 3)) {
      const around = await listNews(db, {
        symbols: [symbol],
        from: new Date(`${w.from}T00:00:00Z`),
        to: new Date(`${w.to}T23:59:59Z`),
        limit: 6,
        aboutOnly: true,
      });
      for (const i of around)
        if (!useful.some((u) => u._id === i._id) && !extra.some((u) => u._id === i._id))
          extra.push(i);
    }
  }
  const all = [...useful, ...extra.slice(0, 8)].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
  );
  try {
    const r = await rollUp({
      model,
      input: {
        symbol,
        ...(name ? { name } : {}),
        items: all.map((item) => ({ item, reaction: reactionOf(item, series) })),
        priceFacts: priceFacts(series),
        politicianTrades: tradeLines,
        days,
      },
      ...(opts.signal ? { signal: opts.signal } : {}),
      ...(opts.ollamaFetch ? { fetchImpl: opts.ollamaFetch } : {}),
    });
    r.newestItemAt = newest;
    r.itemCount = useful.length;
    await saveNewsRollup(db, { _id: symbol, ...r });
    return { analyzed, rolled: true };
  } catch (err) {
    warnings.push(
      `${symbol} roll-up: ${err instanceof Error ? err.message.slice(0, 160) : String(err)}`,
    );
    return { analyzed, rolled: false };
  }
}

/** Fetch new items for each ticker, then have the local AI read them. */
export async function refreshNews(db: Db, opts: RefreshNewsOptions): Promise<RefreshNewsReport> {
  const now = opts.now ?? new Date();
  const warnings: string[] = [];
  const report: RefreshNewsReport = {
    symbols: opts.symbols.length,
    newItems: 0,
    analyzed: 0,
    rollups: 0,
    model: null,
    warnings,
  };
  const progress = async (p: number, m: string) => opts.onProgress?.(Math.round(p), m);

  if (opts.sec) {
    const updated = await secCompaniesUpdatedAt(db);
    if (!updated || now.getTime() - updated.getTime() > 7 * DAY) {
      try {
        await progress(1, "Getting the SEC's list of companies");
        await saveSecCompanies(db, await opts.sec.companies(), now);
      } catch (err) {
        warnings.push(`SEC company list: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  const n = opts.symbols.length || 1;
  for (const [i, symbol] of opts.symbols.entries()) {
    if (opts.signal?.aborted) break;
    await progress(2 + (i / n) * 38, `Fetching news for ${symbol}`);
    report.newItems += await fetchSymbol(db, symbol, opts, { deep: !!opts.deep, now }, warnings);
  }

  const picked = opts.skipAi
    ? { model: null, problem: "AI reading is switched off in Settings." }
    : await pickModel(opts.ollamaFetch, opts.model);
  if (picked.model === null) {
    report.aiProblem = "problem" in picked ? picked.problem : "No AI model.";
  } else {
    report.model = picked.model;
    for (const [i, symbol] of opts.symbols.entries()) {
      if (opts.signal?.aborted) break;
      await progress(40 + (i / n) * 60, `AI reading ${symbol}'s news (${picked.model})`);
      const r = await analyzeSymbol(
        db,
        symbol,
        picked.model,
        {
          deep: !!opts.deep,
          reanalyze: !!opts.reanalyze,
          now,
          ...(opts.signal ? { signal: opts.signal } : {}),
          ...(opts.ollamaFetch ? { ollamaFetch: opts.ollamaFetch } : {}),
        },
        warnings,
      );
      report.analyzed += r.analyzed;
      if (r.rolled) report.rollups++;
    }
  }
  await progress(100, "Done");
  if (!opts.deep)
    await setNewsStatus(db, {
      lastRunAt: now,
      lastError: warnings.slice(0, 3).join(" · "),
      lastReport: { ...report, warnings: warnings.slice(0, 20) },
    });
  return report;
}
