import type { Db } from "mongodb";
import {
  distinctPoliticians,
  enqueueJob,
  knownFilingIds,
  listFollowedPoliticians,
  listPots,
  politicianSymbols,
  recentlyTradedSymbols,
  saveFiling,
  saveProfiles,
  setPoliticianStatus,
  symbolDirectoryCollection,
  type PoliticianFilingDoc,
} from "@strategy-lab/db";
import type { Chamber, PoliticianTrade } from "@strategy-lab/shared";
import { unzip } from "./zip";
import type { AlpacaClient } from "../data/alpaca";
import { ingestSome } from "../research";
import { lateBy } from "./house";
import { HOUSE_BASE, parseHouseIndex, parseHousePtr, pdfItems, type HouseIndexRow } from "./house";
import {
  LEGISLATORS_HISTORICAL_URLS,
  LEGISLATORS_MIRROR_URL,
  LEGISLATORS_URL,
  matchMembers,
  type Legislator,
} from "./members";
import { cachePhotos, type PhotoOptions, type PhotoReport } from "./photos";
import { SenateClient, parseSenatePtr, type SenateReportRow } from "./senate";
import type { ParsedTrade } from "./types";

type Progress = (p: number, m: string) => Promise<void> | void;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface PoliticianRefreshReport {
  house: { checked: number; added: number; trades: number; paper: number; failed: number };
  senate: {
    checked: number;
    added: number;
    trades: number;
    paper: number;
    failed: number;
    error?: string;
  };
  prices?: { symbols: number; skipped?: string };
  members?: { matched: number; former?: number; photos?: PhotoReport; error?: string };
  potsQueued: number;
}

export interface RefreshOptions {
  fromYear: number;
  reparse?: boolean;
  /** People whose tickers should get prices (besides followed people and copy pots). */
  memberKeys?: string[];
  alpaca?: AlpacaClient;
  dataStart: string;
  /** Which chambers to check (Settings). Both by default. */
  chambers?: { house: boolean; senate: boolean };
  tradingDate: string;
  /** Optional free Congress.gov key, used for photos the first source doesn't have. */
  congressGovKey?: string;
  fetchFn?: typeof fetch;
  /** Pause between requests to the government sites, to be polite. */
  pauseMs?: number;
  signal?: AbortSignal;
  onProgress?: Progress;
  now?: Date;
}

function toTrades(
  parsed: ParsedTrade[],
  who: {
    chamber: Chamber;
    memberKey: string;
    memberName: string;
    state?: string;
    disclosedDate: string;
    url: string;
  },
): Omit<PoliticianTrade, "_id" | "filingId">[] {
  return parsed.map((t) => ({
    ...t,
    chamber: who.chamber,
    memberKey: who.memberKey,
    memberName: who.memberName,
    ...(who.state ? { state: who.state } : {}),
    disclosedDate: who.disclosedDate,
    lateDays: lateBy(t.tradeDate, who.disclosedDate),
    url: who.url,
  }));
}

/**
 * Downloads new congressional trade reports from the House Clerk and the
 * Senate eFD site, reads them, and saves their trade lines. Then fetches prices
 * for the tickers people are likely to look at, and re-runs copy-trade pots.
 */
export async function refreshPoliticians(
  db: Db,
  opts: RefreshOptions,
): Promise<PoliticianRefreshReport> {
  const f = opts.fetchFn ?? fetch;
  const pause = opts.pauseMs ?? 400;
  const now = opts.now ?? new Date();
  const thisYear = Number(opts.tradingDate.slice(0, 4));
  const report: PoliticianRefreshReport = {
    house: { checked: 0, added: 0, trades: 0, paper: 0, failed: 0 },
    senate: { checked: 0, added: 0, trades: 0, paper: 0, failed: 0 },
    potsQueued: 0,
  };
  const check = () => {
    if (opts.signal?.aborted) throw new Error("Stopped");
  };

  // ---- House: yearly index, then each new report ----
  await opts.onProgress?.(1, "Reading the House's list of trade reports");
  const knownHouse = opts.reparse ? new Set<string>() : await knownFilingIds(db, "house");
  const houseRows: HouseIndexRow[] = [];
  const doHouse = opts.chambers?.house ?? true;
  const doSenate = opts.chambers?.senate ?? true;
  for (let y = opts.fromYear; doHouse && y <= thisYear; y++) {
    check();
    const res = await f(`${HOUSE_BASE}/financial-pdfs/${y}FD.zip`, {
      headers: { "User-Agent": UA },
    });
    if (!res.ok) {
      if (y === thisYear && res.status === 404) continue; // A new year's file may not exist yet.
      throw new Error(`The House list for ${y} didn't download (HTTP ${res.status}).`);
    }
    const files = unzip(await res.arrayBuffer());
    const txt = [...files.entries()].find(([n]) => n.toLowerCase().endsWith(".txt"));
    if (!txt) throw new Error(`The House list for ${y} has an unexpected layout.`);
    houseRows.push(...parseHouseIndex(new TextDecoder().decode(txt[1])));
    await sleep(pause);
  }
  report.house.checked = houseRows.length;
  const newHouse = houseRows.filter((r) => !knownHouse.has(`house-${r.docId}`));

  // ---- Senate: search since the start year ----
  let newSenate: SenateReportRow[] = [];
  const senate = new SenateClient(f);
  if (doSenate)
    try {
      await opts.onProgress?.(3, "Reading the Senate's list of trade reports");
      const knownSenate = opts.reparse ? new Set<string>() : await knownFilingIds(db, "senate");
      const rows: SenateReportRow[] = [];
      for (let start = 0; ; start += 100) {
        check();
        const page = await senate.search(`${opts.fromYear}-01-01`, start);
        rows.push(...page.rows);
        await sleep(pause);
        if (!page.rows.length || rows.length >= page.total) break;
      }
      report.senate.checked = rows.length;
      // Oldest first, so an amendment is read after the report it corrects.
      newSenate = rows
        .filter((r) => !knownSenate.has(`senate-${r.reportId}`))
        .sort((a, b) => (a.filedDate < b.filedDate ? -1 : 1));
    } catch (e) {
      report.senate.error = e instanceof Error ? e.message : String(e);
    }

  const total = newHouse.length + newSenate.length || 1;
  let done = 0;
  const step = async (m: string) => opts.onProgress?.(5 + (85 * done++) / total, m);

  for (const r of newHouse) {
    check();
    await step(`House: ${r.name}, filed ${r.filedDate}`);
    const base: PoliticianFilingDoc = {
      _id: `house-${r.docId}`,
      chamber: "house",
      memberKey: r.memberKey,
      memberName: r.name,
      state: r.stateDst,
      disclosedDate: r.filedDate,
      format: r.format,
      url: r.url,
      status: "parsed",
      tradeCount: 0,
      fetchedAt: now,
    };
    if (r.format === "paper") {
      await saveFiling(db, { ...base, status: "unreadable" }, []);
      report.house.paper++;
      continue;
    }
    try {
      const res = await f(r.url, { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = parseHousePtr(await pdfItems(new Uint8Array(await res.arrayBuffer())));
      const n = await saveFiling(db, base, toTrades(parsed, { ...base, state: r.stateDst }));
      report.house.added++;
      report.house.trades += n;
    } catch (e) {
      await saveFiling(
        db,
        { ...base, status: "failed", error: e instanceof Error ? e.message : String(e) },
        [],
      );
      report.house.failed++;
    }
    await sleep(pause);
  }

  for (const r of newSenate) {
    check();
    await step(`Senate: ${r.name}, filed ${r.filedDate}`);
    const base: PoliticianFilingDoc = {
      _id: `senate-${r.reportId}`,
      chamber: "senate",
      memberKey: r.memberKey,
      memberName: r.name,
      disclosedDate: r.filedDate,
      format: r.format,
      url: r.url,
      status: "parsed",
      tradeCount: 0,
      fetchedAt: now,
    };
    if (r.format === "paper") {
      await saveFiling(db, { ...base, status: "unreadable" }, []);
      report.senate.paper++;
      continue;
    }
    try {
      const parsed = parseSenatePtr(await senate.report(r.url));
      const n = await saveFiling(db, base, toTrades(parsed, base), { amendment: r.amendment });
      report.senate.added++;
      report.senate.trades += n;
    } catch (e) {
      await saveFiling(
        db,
        { ...base, status: "failed", error: e instanceof Error ? e.message : String(e) },
        [],
      );
      report.senate.failed++;
    }
    await sleep(pause);
  }

  // ---- Party, official names and photos, from the public members lists ----
  try {
    check();
    await opts.onProgress?.(88, "Matching people to the members of Congress");
    report.members = await updateMembers(db, {
      fetchFn: f,
      now,
      ...(opts.congressGovKey ? { congressGovKey: opts.congressGovKey } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
      onProgress: (done, total, name) =>
        opts.onProgress?.(88 + (done / Math.max(1, total)) * 2, `Photo of ${name}`),
    });
  } catch (e) {
    report.members = { matched: 0, error: e instanceof Error ? e.message : String(e) };
  }

  // ---- Prices for the tickers people will look at ----
  const pots = (await listPots(db)).filter(
    (p) => p.status === "active" && p.sleeves.some((s) => s.copy),
  );
  const potMembers = pots.flatMap((p) =>
    p.sleeves.flatMap((s) => s.copy?.members.map((m) => m.memberKey) ?? []),
  );
  const followed = (await listFollowedPoliticians(db)).map((x) => x.memberKey);
  const members = [...new Set([...followed, ...potMembers, ...(opts.memberKeys ?? [])])];
  const since = new Date(Date.parse(`${opts.tradingDate}T00:00:00Z`) - 120 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  let symbols = [
    ...new Set([
      ...(await politicianSymbols(db, members)),
      ...(await recentlyTradedSymbols(db, since)),
      "SPY",
    ]),
  ];
  // Only tickers Alpaca lists (foreign shares like "AJINF" often aren't), when the list is loaded.
  const directory = await symbolDirectoryCollection(db)
    .find({ symbol: { $in: symbols } }, { projection: { symbol: 1 } })
    .toArray();
  if (directory.length) {
    const ok = new Set(directory.map((d) => d.symbol));
    symbols = symbols.filter((s) => ok.has(s) || s === "SPY");
  }
  if (!opts.alpaca)
    report.prices = { symbols: 0, skipped: "No Alpaca keys, so no prices were downloaded." };
  else {
    await opts.onProgress?.(90, `Downloading prices for ${symbols.length} tickers`);
    await ingestSome(db, opts.alpaca, symbols, {
      dataStart: opts.dataStart,
      to: opts.tradingDate,
      now,
      onProgress: (p, m) => opts.onProgress?.(90 + p * 0.09, m),
    });
    report.prices = { symbols: symbols.length };
  }

  if (pots.length) {
    await enqueueJob(db, "daily-update", {
      followIds: [],
      potIds: pots.map((p) => p._id.toHexString()),
    });
    report.potsQueued = pots.length;
  }
  await setPoliticianStatus(db, {
    lastRunAt: now,
    fromYear: opts.fromYear,
    lastError: report.senate.error ? `Senate: ${report.senate.error}` : null,
  });
  await opts.onProgress?.(100, `${report.house.trades + report.senate.trades} new trade lines`);
  return report;
}

/** The first address that answers with JSON. */
async function getJson<T>(f: typeof fetch, urls: string[], signal?: AbortSignal): Promise<T> {
  let lastError: unknown;
  for (const url of urls) {
    try {
      const res = await f(url, { headers: { "User-Agent": UA }, signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return (await res.json()) as T;
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Matches everyone in the trade lines to the members lists (current, then
 * former members who served since 2012), stores their official photos, and
 * saves party, name and photo on their profile and trade lines.
 */
export async function updateMembers(
  db: Db,
  opts: Omit<PhotoOptions, "fetchFn"> & { fetchFn?: typeof fetch } = {},
): Promise<{ matched: number; former: number; photos: PhotoReport }> {
  const f = opts.fetchFn ?? fetch;
  const current = await getJson<Legislator[]>(
    f,
    [LEGISLATORS_URL, LEGISLATORS_MIRROR_URL],
    opts.signal,
  );
  // The former-members list is a nice-to-have: carry on without it.
  const former = await getJson<Legislator[]>(f, LEGISLATORS_HISTORICAL_URLS, opts.signal).catch(
    () => [] as Legislator[],
  );
  const people = await distinctPoliticians(db);
  const profiles = matchMembers(people, current, former);
  const currentIds = new Set(current.map((l) => l.id.bioguide));
  const { report, photos } = await cachePhotos(
    db,
    profiles.map((p) => ({ bioguide: p.bioguide, name: p.officialName })),
    { ...opts, fetchFn: f },
  );
  await saveProfiles(
    db,
    profiles.map((p) => {
      const photo = photos.get(p.bioguide.toUpperCase());
      return photo ? { ...p, photo } : p;
    }),
    opts.now,
  );
  return {
    matched: profiles.length,
    former: profiles.filter((p) => !currentIds.has(p.bioguide)).length,
    photos: report,
  };
}
