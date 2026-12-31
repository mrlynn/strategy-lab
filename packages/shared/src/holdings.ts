/**
 * What you actually own: positions read from a broker's portfolio export (or
 * typed in), and the plain arithmetic that turns them into dollar values and
 * gains. Everything here is pure so it can run in the browser (for the import
 * preview), on the server and in tests.
 *
 * Privacy: holdings only ever live in the local MongoDB. Nothing in this file
 * logs or sends them anywhere.
 */

import type { LiveQuote } from "./live-quotes";

export type HoldingSource = "import" | "manual";

/** One position: all the shares of one ticker in one account. */
export interface Holding {
  id: string;
  /** Account label, e.g. "Individual Brokerage -1234" or "My holdings". */
  account: string;
  symbol: string;
  shares: number;
  /** Average price paid per share, if known. */
  costPerShare: number | null;
  source: HoldingSource;
  /** The broker's price and value from the imported file, used when the lab has no prices. */
  filePrice?: number | null;
  fileValue?: number | null;
  /** The day the broker's file was made, "YYYY-MM-DD". */
  fileAsOf?: string | null;
  description?: string;
  updatedAt: string;
}

/** A brokerage account the holdings came from. Trade-history imports (later) attach here too. */
export interface BrokerAccount {
  name: string;
  broker: string;
  /** Uninvested cash in the account, from the last import. */
  cash: number | null;
  lastImportAt: string | null;
}

// ---------------------------------------------------------------------------
// CSV reading

/** Splits CSV text into rows of cells. Handles quotes, doubled quotes and CRLF. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim()));
}

/** "$1,234.50", "(12.30)", "--", "12.5%" -> number or null. */
export function parseAmount(raw: string | undefined): number | null {
  if (raw == null) return null;
  let t = raw.trim();
  if (!t || /^(--|-|n\/a|na)$/i.test(t)) return null;
  let neg = false;
  if (/^\(.*\)$/.test(t)) {
    neg = true;
    t = t.slice(1, -1);
  }
  t = t.replace(/[$,%\s]/g, "");
  if (t.startsWith("+")) t = t.slice(1);
  if (!/^-?\d*\.?\d+(e-?\d+)?$/i.test(t)) return null;
  const v = Number(t);
  if (!Number.isFinite(v)) return null;
  return neg ? -v : v;
}

const norm = (h: string) =>
  h
    .toLowerCase()
    .replace(/[#$%*]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Column names brokers use, normalised (lower case, without $ # % signs).
 * E*TRADE's portfolio download uses "Symbol", "Qty #", "Price Paid $",
 * "Last Price $" and "Value $" in its default view; other views and brokers
 * use the longer names.
 */
const COLUMN_ALIASES = {
  symbol: ["symbol", "ticker", "symbol/cusip", "security symbol"],
  shares: ["qty", "quantity", "shares", "qty (shares)", "share quantity", "units"],
  costPerShare: [
    "price paid",
    "cost/share",
    "cost per share",
    "average cost",
    "avg cost",
    "average cost basis",
    "avg price",
    "average price",
    "unit cost",
    "purchase price",
  ],
  costBasis: [
    "cost basis",
    "cost basis total",
    "total cost",
    "total cost basis",
    "cost",
    "book value",
  ],
  lastPrice: ["last price", "last", "price", "current price", "market price", "last trade"],
  value: ["value", "market value", "current value", "mkt value", "total value"],
  description: ["description", "name", "security description", "security name"],
} as const;
type Column = keyof typeof COLUMN_ALIASES;

function mapHeader(cells: string[]): Partial<Record<Column, number>> | null {
  const out: Partial<Record<Column, number>> = {};
  cells.forEach((c, i) => {
    const n = norm(c);
    for (const [col, names] of Object.entries(COLUMN_ALIASES) as [Column, readonly string[]][])
      if (out[col] === undefined && names.includes(n)) out[col] = i;
  });
  return out.symbol !== undefined && out.shares !== undefined ? out : null;
}

export interface ParsedPosition {
  account: string;
  symbol: string;
  shares: number;
  costPerShare: number | null;
  lastPrice: number | null;
  value: number | null;
  description?: string;
}

export interface ParsedAccount {
  name: string;
  cash: number | null;
  positions: ParsedPosition[];
}

export interface SkippedRow {
  /** 1-based line in the file. */
  line: number;
  what: string;
  reason: string;
}

export interface ParsedPortfolio {
  broker: "E*TRADE" | "Spreadsheet";
  accounts: ParsedAccount[];
  skipped: SkippedRow[];
  /** When the broker made the file, "YYYY-MM-DD", if it says. */
  asOf: string | null;
  /** Set when nothing could be read, in plain words. */
  error?: string;
  /** Things worth knowing that aren't problems, e.g. unvested shares left out. */
  notes?: string[];
}

const STOCK_TICKER = /^[A-Z]{1,5}(\.[A-Z]{1,2})?$/;

/** Keeps the last four digits of long account numbers, so the label stays recognisable. */
export function maskAccount(name: string): string {
  return name.replace(/\d{5,}/g, (d) => `…${d.slice(-4)}`).trim();
}

const looksLikeAccount = (s: string) =>
  /(brokerage|ira|roth|401|individual|joint|trust|account|custodial|sep|simple)/i.test(s) ||
  /[-–]\s*\d{3,}$/.test(s) ||
  /x{2,}\d{3,}/i.test(s);

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

function findDate(text: string): string | null {
  // "Generated at Dec 07 2026 08:15 PM ET" (E*TRADE) or "as of 12/07/2026".
  const m1 = /generated at\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i.exec(text);
  if (m1) {
    const mon = MONTHS.indexOf(m1[1]!.toLowerCase());
    if (mon >= 0) return `${m1[3]}-${String(mon + 1).padStart(2, "0")}-${m1[2]!.padStart(2, "0")}`;
  }
  const m2 = /(?:as of|generated|downloaded)[^0-9]{0,20}(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(text);
  if (m2) return `${m2[3]}-${m2[1]!.padStart(2, "0")}-${m2[2]!.padStart(2, "0")}`;
  return null;
}

/**
 * Reads a portfolio (positions) export. Built for E*TRADE's "Download"
 * from the Portfolios page, which has a few lines of account summary, then a
 * positions table that ends with CASH and TOTAL rows. Any CSV with a ticker
 * column and a share-count column also works, so a hand-made spreadsheet
 * saved as CSV is fine.
 *
 * Several positions of the same ticker in one account (tax lots) are added
 * together, with their average price paid.
 */
export function parsePortfolioCsv(text: string): ParsedPortfolio {
  const rows = csvRows(text);
  const planHeader = rows.findIndex(isStockPlanHeader);
  if (planHeader >= 0) return parseStockPlan(rows, planHeader);
  const isEtrade =
    /view summary|qty #|price paid \$|generated at|account summary/i.test(text) ||
    /e\*?trade/i.test(text);
  const fallbackAccount = isEtrade ? "E*TRADE" : "Imported";
  const result: ParsedPortfolio = {
    broker: isEtrade ? "E*TRADE" : "Spreadsheet",
    accounts: [],
    skipped: [],
    asOf: findDate(text),
  };

  // Account names from an "Account Summary" table (first column), if present.
  const summaryAccounts: string[] = [];
  let account: string | null = null;
  let cols: Partial<Record<Column, number>> | null = null;
  let inSummary = false;
  const byAccount = new Map<string, ParsedAccount>();
  const accountFor = (name: string) => {
    let a = byAccount.get(name);
    if (!a) {
      a = { name, cash: null, positions: [] };
      byAccount.set(name, a);
      result.accounts.push(a);
    }
    return a;
  };

  rows.forEach((cells, idx) => {
    const line = idx + 1;
    const filled = cells.filter((c) => c !== "");
    if (!filled.length) {
      cols = null;
      inSummary = false;
      return;
    }
    const header = mapHeader(cells);
    if (header) {
      cols = header;
      inSummary = false;
      return;
    }
    const first = filled[0]!;
    if (/^account\s*summary$/i.test(first) && filled.length === 1) {
      inSummary = true;
      return;
    }
    if (inSummary) {
      if (/^account$/i.test(cells[0] ?? "")) return; // its header row
      if (cells[0] && looksLikeAccount(cells[0])) summaryAccounts.push(maskAccount(cells[0]));
      return;
    }
    if (!cols) {
      // A lone label line just before a positions table names the account.
      if (filled.length === 1 && looksLikeAccount(first) && !/summary|generated/i.test(first))
        account = maskAccount(first);
      return;
    }
    const c = cols as Partial<Record<Column, number>>;
    const get = (k: Column) => (c[k] === undefined ? undefined : cells[c[k]!]);
    const rawSym = (get("symbol") ?? "").trim();
    const acctName =
      account ?? (summaryAccounts.length === 1 ? summaryAccounts[0]! : fallbackAccount);
    const what = rawSym || filled.slice(0, 3).join(" ");
    const upper = rawSym.toUpperCase();

    if (/^(total|totals|account total)s?$/i.test(rawSym) || /^total\b/i.test(first)) return;
    if (/^(cash|cash & cash investments|money market|cash and sweep)/i.test(rawSym)) {
      const v = parseAmount(get("value")) ?? parseAmount(cells.filter(Boolean).at(-1));
      if (v != null) {
        const a = accountFor(acctName);
        a.cash = (a.cash ?? 0) + v;
      }
      return;
    }
    if (!rawSym) {
      result.skipped.push({ line, what, reason: "No ticker on this line." });
      return;
    }
    if (/\b(call|put)\b/i.test(rawSym) || /\$\d/.test(rawSym)) {
      result.skipped.push({ line, what, reason: "Options aren't supported yet." });
      return;
    }
    // "BRK B", "BRK/B" and "BRK-B" all mean class B shares, written BRK.B here.
    const sym = upper.replace(/^([A-Z]{1,5})[\s/-]+([A-Z]{1,2})$/, "$1.$2").replace(/\s+/g, "");
    if (!STOCK_TICKER.test(sym)) {
      result.skipped.push({
        line,
        what,
        reason: "Not a stock or fund ticker (maybe a bond, CD or cash fund).",
      });
      return;
    }
    const shares = parseAmount(get("shares"));
    if (shares == null || shares === 0) {
      result.skipped.push({ line, what, reason: "No share count." });
      return;
    }
    if (shares < 0) {
      result.skipped.push({ line, what, reason: "Short positions aren't supported." });
      return;
    }
    let cps = parseAmount(get("costPerShare"));
    const basis = parseAmount(get("costBasis"));
    if ((cps == null || cps <= 0) && basis != null && basis > 0) cps = basis / shares;
    if (cps != null && cps <= 0) cps = null;
    const desc = get("description");
    const pos: ParsedPosition = {
      account: acctName,
      symbol: sym,
      shares,
      costPerShare: cps,
      lastPrice: parseAmount(get("lastPrice")),
      value: parseAmount(get("value")),
      ...(desc ? { description: desc } : {}),
    };
    const a = accountFor(acctName);
    const same = a.positions.find((p) => p.symbol === sym);
    if (!same) a.positions.push(pos);
    else {
      const total = same.shares + shares;
      same.costPerShare =
        same.costPerShare != null && cps != null
          ? (same.costPerShare * same.shares + cps * shares) / total
          : null;
      same.shares = total;
      if (same.value != null && pos.value != null) same.value += pos.value;
      same.lastPrice ??= pos.lastPrice;
    }
  });

  // An account that only ever had a cash line still shows up; one with nothing doesn't.
  result.accounts = result.accounts.filter((a) => a.positions.length || a.cash != null);
  if (!result.accounts.some((a) => a.positions.length))
    result.error = rows.some((r) => mapHeader(r))
      ? "The file has a positions table but no stock or fund rows the lab can read."
      : "Couldn't find a positions table. The file needs a column for the ticker (like “Symbol”) and one for the number of shares (like “Qty #” or “Quantity”).";
  return result;
}

// ---------------------------------------------------------------------------
// Valuing holdings

export interface PriceNow {
  /** Latest close, as traded. */
  close: number;
  date: string;
  /** Change from the previous close, as a fraction (split-safe). */
  dayChange: number | null;
}

/**
 * Stored closes with live prices laid over them, wherever the live one is from
 * the same trading day or a newer one.
 */
export function withLivePrices(
  stored: ReadonlyMap<string, PriceNow>,
  quotes: Iterable<Pick<LiveQuote, "symbol" | "day" | "price" | "changePct">>,
): Map<string, PriceNow> {
  const out = new Map(stored);
  for (const q of quotes) {
    const old = stored.get(q.symbol);
    if (q.price == null || q.price <= 0 || (old && q.day < old.date)) continue;
    out.set(q.symbol, { close: q.price, date: q.day, dayChange: q.changePct });
  }
  return out;
}

export interface HoldingValue {
  holding: Holding;
  price: number | null;
  priceDate: string | null;
  /** Where the price came from: the lab's stored prices or the broker's file. */
  priceFrom: "lab" | "file" | null;
  value: number | null;
  cost: number | null;
  gain: number | null;
  gainPct: number | null;
  dayGain: number | null;
  /** Share of the invested total (not counting cash). */
  weight: number | null;
}

export interface PortfolioTotals {
  value: number;
  /** Cost of the positions whose cost is known. */
  cost: number;
  /** Gain on positions with both a value and a known cost. */
  gain: number;
  gainPct: number | null;
  dayGain: number;
  /** Value of the positions that have a daily change, for today's %. */
  dayGainPct: number | null;
  cash: number;
  /** Positions with no price at all (not in the lab yet and none in the file). */
  unpriced: number;
  /** Positions with no price paid, left out of the gain. */
  noCost: number;
}

export interface OwnedPortfolio {
  rows: HoldingValue[];
  totals: PortfolioTotals;
}

/** Values every holding at its latest price and adds them up. */
export function valuePortfolio(
  holdings: readonly Holding[],
  prices: ReadonlyMap<string, PriceNow>,
  cash = 0,
): OwnedPortfolio {
  const rows: HoldingValue[] = holdings.map((h) => {
    const p = prices.get(h.symbol);
    const filePrice =
      h.filePrice ?? (h.fileValue != null && h.shares ? h.fileValue / h.shares : null);
    const price = p?.close ?? filePrice ?? null;
    const priceFrom = p ? "lab" : filePrice != null ? "file" : null;
    const value = price == null ? null : price * h.shares;
    const cost = h.costPerShare == null ? null : h.costPerShare * h.shares;
    const gain = value != null && cost != null ? value - cost : null;
    const dayGain =
      p?.dayChange != null && value != null ? value - value / (1 + p.dayChange) : null;
    return {
      holding: h,
      price,
      priceDate: p?.date ?? (filePrice != null ? (h.fileAsOf ?? null) : null),
      priceFrom,
      value,
      cost,
      gain,
      gainPct: gain != null && cost ? gain / cost : null,
      dayGain,
      weight: null,
    };
  });
  let value = 0;
  let costWithGain = 0;
  let gain = 0;
  let dayGain = 0;
  let dayBase = 0;
  for (const r of rows) {
    if (r.value != null) value += r.value;
    if (r.gain != null) {
      gain += r.gain;
      costWithGain += r.cost!;
    }
    if (r.dayGain != null) {
      dayGain += r.dayGain;
      dayBase += r.value! - r.dayGain;
    }
  }
  for (const r of rows) r.weight = r.value != null && value > 0 ? r.value / value : null;
  rows.sort(
    (a, b) => (b.value ?? -1) - (a.value ?? -1) || a.holding.symbol.localeCompare(b.holding.symbol),
  );
  return {
    rows,
    totals: {
      value,
      cost: rows.reduce((s, r) => s + (r.cost ?? 0), 0),
      gain,
      gainPct: costWithGain > 0 ? gain / costWithGain : null,
      dayGain,
      dayGainPct: dayBase > 0 ? dayGain / dayBase : null,
      cash,
      unpriced: rows.filter((r) => r.value == null).length,
      noCost: rows.filter((r) => r.cost == null).length,
    },
  };
}

/** Holdings of one ticker across accounts, added together. */
export function positionOf(
  portfolio: OwnedPortfolio,
  symbol: string,
): {
  shares: number;
  costPerShare: number | null;
  value: number | null;
  cost: number | null;
  gain: number | null;
  gainPct: number | null;
  dayGain: number | null;
  weight: number | null;
  accounts: string[];
} | null {
  const rows = portfolio.rows.filter((r) => r.holding.symbol === symbol);
  if (!rows.length) return null;
  const shares = rows.reduce((s, r) => s + r.holding.shares, 0);
  const allCost = rows.every((r) => r.cost != null);
  const cost = allCost ? rows.reduce((s, r) => s + r.cost!, 0) : null;
  const allValue = rows.every((r) => r.value != null);
  const value = allValue ? rows.reduce((s, r) => s + r.value!, 0) : null;
  const gain = value != null && cost != null ? value - cost : null;
  const dayGain = rows.every((r) => r.dayGain != null)
    ? rows.reduce((s, r) => s + r.dayGain!, 0)
    : null;
  return {
    shares,
    costPerShare: cost != null && shares ? cost / shares : null,
    value,
    cost,
    gain,
    gainPct: gain != null && cost ? gain / cost : null,
    dayGain,
    weight: value != null && portfolio.totals.value > 0 ? value / portfolio.totals.value : null,
    accounts: [...new Set(rows.map((r) => r.holding.account))],
  };
}

/** Shares shown without needless decimals: 40, 12.5, 0.3271. */
export function sharesText(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString("en-US")
    : n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

// ---------------------------------------------------------------------------
// E*TRADE stock plan downloads (RSUs, ESPP)

/**
 * The stock plan "Download expanded" file stacks several kinds of rows (one
 * per grant, one per vest, tax rows...) under a single wide header in which
 * some names repeat, such as "Sellable Qty.". Each kind of row fills its own
 * stretch of columns, named by "Record Type" in the first column.
 */
function isStockPlanHeader(cells: string[]): boolean {
  const n = cells.map(norm);
  return (
    n.includes("record type") && n.includes("symbol") && n.some((c) => c.startsWith("sellable qty"))
  );
}

const PLAN_COST = [
  "est. cost basis (per share):",
  "est. cost basis (per share)",
  "cost basis (per share)",
  "cost basis per share",
  "purchase price",
];

function parseStockPlan(rows: string[][], headerAt: number): ParsedPortfolio {
  const header = rows[headerAt]!.map(norm);
  const idx = (pred: (h: string) => boolean) => header.flatMap((h, i) => (pred(h) ? [i] : []));
  const symCol = header.indexOf("symbol");
  const typeCol = header.indexOf("record type");
  const sellable = idx((h) => h.startsWith("sellable qty"));
  const unvestedCol = header.findIndex((h) => h.startsWith("unvested qty"));
  const costCols = idx((h) => PLAN_COST.includes(h));
  const isEspp = header.some((h) => h === "purchase date" || h === "purchase price");
  const isRsu = header.some((h) => h === "grant date" || h.startsWith("vest"));
  const name =
    isEspp && !isRsu ? "Stock plan (ESPP)" : isRsu && !isEspp ? "Stock plan (RSUs)" : "Stock plan";
  const result: ParsedPortfolio = {
    broker: "E*TRADE",
    accounts: [],
    skipped: [],
    asOf: findDate(rows.map((r) => r.join(" ")).join("\n")),
    notes: [],
  };

  const shares = new Map<string, number>();
  const unvested = new Map<string, number>();
  const cost = new Map<string, { sum: number; weight: number }>();
  const order: string[] = [];
  let current: string | null = null;

  for (let r = headerAt + 1; r < rows.length; r++) {
    const cells = rows[r]!;
    if (!cells.some((c) => c !== "")) continue;
    const type = (cells[typeCol] ?? "").trim();
    if (/total|summary/i.test(type)) continue;
    const rawSym = (cells[symCol] ?? "").trim().toUpperCase();
    if (rawSym) {
      const sym = rawSym.replace(/^([A-Z]{1,5})[\s/-]+([A-Z]{1,2})$/, "$1.$2");
      if (!STOCK_TICKER.test(sym)) {
        result.skipped.push({ line: r + 1, what: rawSym, reason: "Not a stock ticker." });
        current = null;
        continue;
      }
      current = sym;
      if (!order.includes(sym)) order.push(sym);
      // The first "Sellable Qty." column belongs to the row that names the ticker
      // (a grant or purchase): shares that are yours now and can be sold.
      const q = parseAmount(cells[sellable[0]!]);
      if (q != null && q > 0) shares.set(sym, (shares.get(sym) ?? 0) + q);
      const u = unvestedCol >= 0 ? parseAmount(cells[unvestedCol]) : null;
      if (u != null && u > 0) unvested.set(sym, (unvested.get(sym) ?? 0) + u);
    }
    if (!current) continue;
    // Price paid per share, weighted by the sellable shares on the same row
    // (the nearest "Sellable Qty." to its left), else counted once.
    for (const cc of costCols) {
      const c = parseAmount(cells[cc]);
      if (c == null || c <= 0) continue;
      const near = sellable.filter((i) => i < cc).at(-1);
      const w =
        (near != null ? parseAmount(cells[near]) : null) ?? parseAmount(cells[sellable[0]!]) ?? 1;
      if (w <= 0) continue;
      const e = cost.get(current) ?? { sum: 0, weight: 0 };
      e.sum += c * w;
      e.weight += w;
      cost.set(current, e);
      break;
    }
  }

  const positions: ParsedPosition[] = [];
  for (const sym of order) {
    const q = shares.get(sym) ?? 0;
    const u = unvested.get(sym);
    if (u)
      result.notes!.push(
        `${sharesText(u)} ${sym} shares haven't vested yet, so they aren't yours to sell and are left out.`,
      );
    if (q <= 0) {
      result.notes!.push(`No sellable ${sym} shares in this file.`);
      continue;
    }
    const c = cost.get(sym);
    positions.push({
      account: name,
      symbol: sym,
      shares: q,
      costPerShare: c && c.weight > 0 ? c.sum / c.weight : null,
      lastPrice: null,
      value: null,
    });
  }
  if (positions.length) result.accounts.push({ name, cash: null, positions });
  else
    result.error =
      "This looks like an E*TRADE stock plan file, but it has no shares you can sell yet (only unvested ones, or none).";
  if (positions.some((p) => p.costPerShare == null))
    result.notes!.push(
      "Some price-paid values weren't in the file. For RSUs that's the share price on the day they vested; you can type it in with Edit after saving.",
    );
  return result;
}
