/**
 * Unvested stock awards (RSUs): shares an employer has promised you, which
 * become yours on set dates ("vest dates"). Until a date passes those shares
 * aren't owned, so they're kept apart from holdings and never counted in
 * "what I own" totals. On a vest date the shares turn into ordinary shares
 * at that day's price, which becomes their price paid (cost basis).
 */

export interface VestEvent {
  /** Calendar date, YYYY-MM-DD. */
  date: string;
  shares: number;
}

export interface RsuGrant {
  id: string;
  symbol: string;
  /** Calendar date the award was granted, YYYY-MM-DD, or null if unknown. */
  grantDate: string | null;
  /** Optional label, such as "2026 new-hire grant". */
  name: string | null;
  /** Sorted by date, one entry per date. */
  vests: VestEvent[];
  /** A price you typed, used only while the lab has no market price. */
  manualPrice: number | null;
  manualPriceDate: string | null;
  updatedAt: string;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. 31-Feb
  return dt.toISOString().slice(0, 10);
}

/**
 * Finds one date in a piece of text and returns it with the rest of the text.
 * Understands 15-May-2027, 15 May 2027, May 15, 2027, 2027-05-15 and 5/15/2027
 * (US month-first order, as E*TRADE shows it).
 */
export function findDate(text: string): { date: string; rest: string } | null {
  const t = text.trim();
  const tries: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    [/(\d{4})-(\d{1,2})-(\d{1,2})/, (m) => iso(+m[1]!, +m[2]!, +m[3]!)],
    [/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/, (m) => iso(+m[3]!, +m[1]!, +m[2]!)],
    [
      /(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s-,]+(\d{2,4})/,
      (m) => {
        const mo = MONTHS[m[2]!.toLowerCase()];
        return mo ? iso(+m[3]!, mo, +m[1]!) : null;
      },
    ],
    [
      /([A-Za-z]{3,9})\.?[\s-]+(\d{1,2}),?[\s-]+(\d{4})/,
      (m) => {
        const mo = MONTHS[m[1]!.toLowerCase()];
        return mo ? iso(+m[3]!, mo, +m[2]!) : null;
      },
    ],
  ];
  for (const [re, toIso] of tries) {
    const m = t.match(re);
    if (!m) continue;
    const date = toIso(m);
    if (!date) continue;
    return { date, rest: (t.slice(0, m.index) + " " + t.slice(m.index! + m[0].length)).trim() };
  }
  return null;
}

export interface ParsedSchedule {
  /** Rows as typed, in the order typed (duplicates kept so the preview shows them). */
  rows: (VestEvent & { line: number; text: string })[];
  /** Lines that couldn't be read. Saving is blocked while there are any. */
  problems: string[];
  /** Things that look like typos but don't stop saving. */
  warnings: string[];
  /** One entry per date, sorted: what gets saved. */
  vests: VestEvent[];
}

/**
 * Reads a vesting schedule pasted as text, one vest per line: a date and a
 * number of shares, in either order, separated by spaces, tabs or commas.
 * Header lines with no numbers are skipped.
 */
export function parseVestingSchedule(text: string): ParsedSchedule {
  const out: ParsedSchedule = { rows: [], problems: [], warnings: [], vests: [] };
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const found = findDate(line);
    if (!found) {
      if (!/\d/.test(line)) return; // a header like "Vest date  Shares"
      out.problems.push(`Line ${i + 1} ("${line}"): couldn't find a date. Try 15-May-2027.`);
      return;
    }
    const nums = (found.rest.match(/\d[\d,]*(\.\d+)?/g) ?? [])
      .map((n) => Number(n.replace(/,/g, "")))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length !== 1) {
      out.problems.push(
        `Line ${i + 1} ("${line}"): ${nums.length ? "more than one number" : "no number of shares"} next to the date.`,
      );
      return;
    }
    out.rows.push({ date: found.date, shares: nums[0]!, line: i + 1, text: line });
  });

  const byDate = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const r of out.rows) {
    if (seen.has(r.date))
      out.warnings.push(
        `Lines ${seen.get(r.date)} and ${r.line} both say ${r.date}. If one is a typo, fix it; otherwise their shares are added together.`,
      );
    else seen.set(r.date, r.line);
    byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.shares);
  }
  for (let i = 1; i < out.rows.length; i++) {
    const prev = out.rows[i - 1]!;
    const cur = out.rows[i]!;
    if (cur.date < prev.date) {
      out.warnings.push(
        `Line ${cur.line} (${cur.date}) comes earlier than the line before it (${prev.date}). Is the year right?`,
      );
    }
  }
  out.vests = [...byDate]
    .map(([date, shares]) => ({ date, shares }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!out.rows.length && !out.problems.length)
    out.problems.push("Paste at least one line with a date and a number of shares.");
  return out;
}

export type GrantPriceSource = "market" | "manual" | null;

export interface GrantSummary {
  total: number;
  vested: number;
  unvested: number;
  /** 0..1 */
  vestedShare: number;
  next: VestEvent | null;
  daysToNext: number | null;
  last: VestEvent | null;
  price: number | null;
  priceDate: string | null;
  priceFrom: GrantPriceSource;
  /** Unvested shares times the price. An estimate: the price on each vest day will differ. */
  unvestedValue: number | null;
  /** Shares due in the next 12 months, and their value at today's price. */
  nextYearShares: number;
  nextYearValue: number | null;
  /** Every vest with its status and running total. */
  schedule: (VestEvent & {
    status: "vested" | "next" | "later";
    runningTotal: number;
    value: number | null;
  })[];
}

const DAY = 86_400_000;
const days = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/** Where a grant stands on `today` (YYYY-MM-DD), valued at `market` or the typed price. */
export function summarizeGrant(
  grant: Pick<RsuGrant, "vests" | "manualPrice" | "manualPriceDate">,
  today: string,
  market: { close: number; date: string } | null,
): GrantSummary {
  const price = market?.close ?? grant.manualPrice ?? null;
  const priceFrom: GrantPriceSource = market
    ? "market"
    : grant.manualPrice != null
      ? "manual"
      : null;
  const priceDate = market?.date ?? (grant.manualPrice != null ? grant.manualPriceDate : null);
  const vests = [...grant.vests].sort((a, b) => a.date.localeCompare(b.date));
  const total = vests.reduce((s, v) => s + v.shares, 0);
  const vested = vests.filter((v) => v.date <= today).reduce((s, v) => s + v.shares, 0);
  const next = vests.find((v) => v.date > today) ?? null;
  const inYear = new Date(Date.parse(`${today}T00:00:00Z`) + 365 * DAY).toISOString().slice(0, 10);
  const nextYearShares = vests
    .filter((v) => v.date > today && v.date <= inYear)
    .reduce((s, v) => s + v.shares, 0);
  let run = 0;
  const schedule = vests.map((v) => {
    run += v.shares;
    return {
      ...v,
      status: (v.date <= today ? "vested" : v === next ? "next" : "later") as
        "vested" | "next" | "later",
      runningTotal: run,
      value: price != null ? v.shares * price : null,
    };
  });
  const unvested = total - vested;
  return {
    total,
    vested,
    unvested,
    vestedShare: total > 0 ? vested / total : 0,
    next,
    daysToNext: next ? days(today, next.date) : null,
    last: vests.at(-1) ?? null,
    price,
    priceDate,
    priceFrom,
    unvestedValue: price != null ? unvested * price : null,
    nextYearShares,
    nextYearValue: price != null ? nextYearShares * price : null,
    schedule,
  };
}

/** Schedule as text, one "1-Mar-2027  400" line per vest, for editing. */
export function scheduleText(vests: readonly VestEvent[]): string {
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return vests
    .map((v) => {
      const [y, m, d] = v.date.split("-");
      return `${d}-${M[+m! - 1]}-${y}  ${v.shares}`;
    })
    .join("\n");
}

export interface ProjectedVest extends VestEvent {
  /** Years from today to the vest date. */
  years: number;
  /** Price on the vest date if it changed by `yearlyChange` every year. */
  price: number;
  value: number;
  /** Value of this and every earlier unvested batch. */
  runningValue: number;
  /** The same batch at today's price, for comparison. */
  flatValue: number;
}

export interface VestProjection {
  rows: ProjectedVest[];
  totalShares: number;
  totalValue: number;
  flatValue: number;
  /** After setting aside `taxRate` of each batch. */
  afterTax: number;
}

/**
 * A what-if, not a forecast: the price moves by `yearlyChange` (0.1 = +10%)
 * each year from `today`, compounding, and each future batch is worth its
 * shares times the price on its date. Batches already vested are left out.
 */
export function projectVests(
  vests: readonly VestEvent[],
  today: string,
  price: number,
  yearlyChange: number,
  taxRate = 0,
): VestProjection {
  let running = 0;
  let flat = 0;
  const rows: ProjectedVest[] = [];
  for (const v of [...vests].sort((a, b) => a.date.localeCompare(b.date))) {
    if (v.date <= today) continue;
    const years = days(today, v.date) / 365.25;
    const p = price * Math.pow(1 + yearlyChange, years);
    const value = v.shares * p;
    running += value;
    flat += v.shares * price;
    rows.push({ ...v, years, price: p, value, runningValue: running, flatValue: v.shares * price });
  }
  const rate = Math.min(Math.max(taxRate, 0), 1);
  return {
    rows,
    totalShares: rows.reduce((s, r) => s + r.shares, 0),
    totalValue: running,
    flatValue: flat,
    afterTax: running * (1 - rate),
  };
}

/**
 * The yearly change that takes `price` today to `target` on `date`.
 * Lets someone say "what if it's $300 by the last vest?".
 */
export function impliedYearlyChange(
  price: number,
  target: number,
  today: string,
  date: string,
): number | null {
  const years = days(today, date) / 365.25;
  if (!(price > 0) || !(target > 0) || years <= 0) return null;
  return Math.pow(target / price, 1 / years) - 1;
}
