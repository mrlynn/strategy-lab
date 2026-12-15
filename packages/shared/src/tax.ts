/**
 * Taxes on what you own, in plain arithmetic: gains and losses from shares you
 * sold (short term or long term), the pay you're taxed on when stock awards
 * vest, wash-sale checks, and a rough year-end estimate of the extra tax your
 * investments add. Everything is pure so it runs in the browser (import
 * preview), on the server and in tests.
 *
 * This is an estimate to plan with, not tax advice and not a tax return. Your
 * broker's 1099-B and your W-2 are the numbers that count.
 *
 * Privacy: sales and buys live only in the local MongoDB.
 */
import { csvRows, parseAmount } from "./holdings";
import { findDate } from "./rsu";
import type { VestEvent } from "./rsu";
import { PA_RATE, rulesFor, type Bracket, type FilingStatus, type TaxYearRules } from "./tax-rules";

export type Term = "short" | "long";

/** Shares you sold: one lot (one purchase date) per sale where the file says so. */
export interface TaxSale {
  id: string;
  symbol: string;
  account: string;
  shares: number;
  /** Day the shares were bought or vested, or null when unknown. */
  acquired: string | null;
  sold: string;
  /** What you got, after fees. */
  proceeds: number;
  /** What you paid (cost basis), or null when unknown. */
  cost: number | null;
  /** Loss your broker already disallowed as a wash sale (a positive number), if the file says. */
  washDisallowed: number;
  /** Short or long as the file says, when it says. */
  termHint: Term | null;
  source: "import" | "manual";
  fileName?: string | null;
}

/** Shares you bought (or that vested), kept for matching sales and wash-sale checks. */
export interface TaxBuy {
  id: string;
  symbol: string;
  account: string;
  date: string;
  shares: number;
  /** Price per share, or null when unknown. */
  price: number | null;
  source: "import" | "manual" | "vest";
}

// ---------------------------------------------------------------------------
// Dates

const DAY = 86_400_000;
const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
const addDays = (d: string, n: number) => new Date(t(d) + n * DAY).toISOString().slice(0, 10);

/**
 * Long term means held more than one year: the sale has to be after the
 * one-year anniversary of the purchase. Bought 10 Mar 2025 and sold 10 Mar
 * 2026 is still short term; 11 Mar 2026 is long term.
 */
export function termOf(acquired: string, sold: string): Term {
  const [y, m, d] = acquired.split("-").map(Number) as [number, number, number];
  // Feb 29 rolls to Mar 1 in a non-leap year, which errs towards short term.
  const anniversary = new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10);
  return sold > anniversary ? "long" : "short";
}

/** The day a holding bought on `acquired` becomes long term (first day after the anniversary). */
export function longTermFrom(acquired: string): string {
  const [y, m, d] = acquired.split("-").map(Number) as [number, number, number];
  return addDays(new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10), 1);
}

// ---------------------------------------------------------------------------
// Reading broker files

const norm = (h: string) =>
  h
    .toLowerCase()
    .replace(/[#$%*()]/g, " ")
    .replace(/[_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** First header (in this preference order) found in the row, as a column index. */
function pick(cells: string[], names: readonly string[]): number | undefined {
  const normed = cells.map(norm);
  for (const n of names) {
    const i = normed.indexOf(n);
    if (i >= 0) return i;
  }
  return undefined;
}

const SALE_COLUMNS = {
  symbol: ["symbol", "ticker", "security symbol", "symbol cusip"],
  shares: ["quantity", "qty", "shares", "share quantity", "quantity sold", "units"],
  acquired: [
    "date acquired",
    "acquired",
    "acquisition date",
    "date opened",
    "open date",
    "purchase date",
    "date purchased",
    "vest date",
  ],
  sold: [
    "date sold",
    "sold",
    "sale date",
    "date closed",
    "close date",
    "disposition date",
    "date of sale",
  ],
  proceeds: [
    "total proceeds",
    "proceeds",
    "sales proceeds",
    "gross proceeds",
    "proceeds amount",
    "net proceeds",
  ],
  proceedsEach: ["proceeds per share", "sale price per share", "sale price"],
  // E*TRADE's stock plan file has both "Acquisition Cost" (what you paid, often
  // $0 for RSUs) and "Adjusted Basis" (which adds the pay you were taxed on).
  // The adjusted one is the right cost.
  cost: [
    "adjusted cost basis",
    "adjusted basis",
    "cost basis",
    "total cost basis",
    "cost basis total",
    "basis",
    "total cost",
    "cost",
    "acquisition cost",
  ],
  costEach: [
    "adjusted cost basis per share",
    "adjusted basis per share",
    "cost basis per share",
    "cost per share",
    "acquisition cost per share",
  ],
  wash: [
    "wash sale loss disallowed",
    "wash sale disallowed",
    "wash sale disallowed loss",
    "disallowed loss",
    "wash sale adjustment",
    "wash sale",
  ],
  term: [
    "term",
    "capital gains status",
    "holding period",
    "short long term",
    "short term long term",
    "gain type",
  ],
  recordType: ["record type"],
  account: ["account", "account name", "account number"],
} as const;

const TRADE_COLUMNS = {
  date: [
    "transactiondate",
    "transaction date",
    "trade date",
    "activity trade date",
    "date",
    "activity date",
  ],
  type: ["transactiontype", "transaction type", "activity type", "action", "type", "transaction"],
  symbol: ["symbol", "ticker"],
  shares: ["quantity", "qty", "shares"],
  price: ["price", "price per share", "execution price"],
  amount: ["amount", "net amount", "total amount"],
  fees: ["commission", "fees", "fees & comm", "fees comm", "commissions"],
  securityType: ["securitytype", "security type"],
  account: ["account", "account name"],
} as const;

export interface ParsedTaxFile {
  kind: "sales" | "trades" | null;
  broker: string;
  sales: Omit<TaxSale, "id" | "source" | "fileName">[];
  buys: Omit<TaxBuy, "id" | "source">[];
  /** Sells from a trade history file: their cost is worked out from your buys. */
  skipped: { line: number; what: string; reason: string }[];
  notes: string[];
  error?: string;
}

function dateCell(raw: string | undefined): string | null {
  if (!raw) return null;
  if (/various/i.test(raw)) return null;
  return findDate(raw)?.date ?? null;
}

function termCell(raw: string | undefined): Term | null {
  if (!raw) return null;
  if (/long/i.test(raw)) return "long";
  if (/short/i.test(raw)) return "short";
  return null;
}

/**
 * Reads a broker download of either kind:
 *  - realized gains and losses ("Gains & Losses", a 1099-B CSV): one row per
 *    lot sold, with dates bought and sold, proceeds and cost;
 *  - a trade history ("Transactions"): buys and sells by date.
 * Columns are found by name, so other brokers' files and hand-made
 * spreadsheets work too.
 */
export function parseTaxFile(text: string, fallbackAccount = "Imported"): ParsedTaxFile {
  const rows = csvRows(text);
  const isEtrade =
    /e\*?trade|morgan stanley/i.test(text) || /record type/i.test(text.slice(0, 400));
  const out: ParsedTaxFile = {
    kind: null,
    broker: isEtrade ? "E*TRADE" : "Spreadsheet",
    sales: [],
    buys: [],
    skipped: [],
    notes: [],
  };
  const account = isEtrade ? "E*TRADE" : fallbackAccount;

  // Find a header row of either kind.
  for (let h = 0; h < Math.min(rows.length, 40); h++) {
    const cells = rows[h]!;
    const sym = pick(cells, SALE_COLUMNS.symbol);
    const sold = pick(cells, SALE_COLUMNS.sold);
    const proceeds = pick(cells, SALE_COLUMNS.proceeds) ?? pick(cells, SALE_COLUMNS.proceedsEach);
    if (sym !== undefined && sold !== undefined && proceeds !== undefined) {
      out.kind = "sales";
      readSales(rows, h, out, account);
      break;
    }
    const date = pick(cells, TRADE_COLUMNS.date);
    const type = pick(cells, TRADE_COLUMNS.type);
    const qty = pick(cells, TRADE_COLUMNS.shares);
    if (sym !== undefined && date !== undefined && type !== undefined && qty !== undefined) {
      out.kind = "trades";
      readTrades(rows, h, out, account);
      break;
    }
  }
  if (!out.kind)
    out.error =
      "The lab couldn't find the columns it needs. A gains-and-losses file needs Symbol, Date Sold and Proceeds; a trade history needs Date, Type (bought or sold), Symbol and Quantity.";
  else if (!out.sales.length && !out.buys.length)
    out.error = "The file has the right columns but no sales or buys the lab could read.";
  return out;
}

function readSales(rows: string[][], h: number, out: ParsedTaxFile, account: string) {
  const head = rows[h]!;
  const c = Object.fromEntries(
    Object.entries(SALE_COLUMNS).map(([k, names]) => [k, pick(head, names)]),
  ) as Record<keyof typeof SALE_COLUMNS, number | undefined>;
  const cell = (r: string[], i: number | undefined) => (i === undefined ? undefined : r[i]);
  let missingCost = 0;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i]!;
    const line = i + 1;
    if (!r.some((x) => x !== "")) continue;
    const rec = cell(r, c.recordType);
    if (rec && !/^sell/i.test(rec)) continue; // E*TRADE "Summary" rows repeat the totals
    const symbol = (cell(r, c.symbol) ?? "").toUpperCase().replace(/\s+/g, "");
    if (!symbol || /^(total|totals|summary)/i.test(symbol)) continue;
    if (!/^[A-Z][A-Z0-9.\-/]{0,9}$/.test(symbol)) {
      out.skipped.push({
        line,
        what: symbol.slice(0, 20),
        reason: "not a stock ticker (options and bonds aren't covered)",
      });
      continue;
    }
    const shares = Math.abs(parseAmount(cell(r, c.shares)) ?? NaN);
    const sold = dateCell(cell(r, c.sold));
    if (!sold) {
      out.skipped.push({ line, what: symbol, reason: "no date sold" });
      continue;
    }
    let proceeds = parseAmount(cell(r, c.proceeds));
    if (proceeds == null && Number.isFinite(shares)) {
      const each = parseAmount(cell(r, c.proceedsEach));
      if (each != null) proceeds = each * shares;
    }
    if (proceeds == null) {
      out.skipped.push({ line, what: symbol, reason: "no proceeds" });
      continue;
    }
    let cost = parseAmount(cell(r, c.cost));
    if (cost == null && Number.isFinite(shares)) {
      const each = parseAmount(cell(r, c.costEach));
      if (each != null) cost = each * shares;
    }
    if (cost == null) missingCost++;
    out.sales.push({
      symbol,
      account: cell(r, c.account) || account,
      shares: Number.isFinite(shares) ? shares : 0,
      acquired: dateCell(cell(r, c.acquired)),
      sold,
      proceeds: Math.abs(proceeds),
      cost: cost == null ? null : Math.abs(cost),
      washDisallowed: Math.abs(parseAmount(cell(r, c.wash)) ?? 0),
      termHint: termCell(cell(r, c.term)),
    });
  }
  if (missingCost)
    out.notes.push(
      `${missingCost} sale(s) have no price paid in the file. You can type it in after saving; until then they count as if you paid nothing.`,
    );
}

function readTrades(rows: string[][], h: number, out: ParsedTaxFile, account: string) {
  const head = rows[h]!;
  const c = Object.fromEntries(
    Object.entries(TRADE_COLUMNS).map(([k, names]) => [k, pick(head, names)]),
  ) as Record<keyof typeof TRADE_COLUMNS, number | undefined>;
  const cell = (r: string[], i: number | undefined) => (i === undefined ? undefined : r[i]);
  let sells = 0;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i]!;
    const line = i + 1;
    if (!r.some((x) => x !== "")) continue;
    const type = (cell(r, c.type) ?? "").toLowerCase();
    const side = /\b(bought|buy|purchase|reinvest)/.test(type)
      ? "buy"
      : /\b(sold|sell|sale)/.test(type)
        ? "sell"
        : null;
    if (!side) continue; // dividends, transfers, interest...
    const sec = (cell(r, c.securityType) ?? "").toLowerCase();
    if (/opt/.test(sec) || /\b(call|put)\b/.test(type)) {
      out.skipped.push({ line, what: cell(r, c.symbol) ?? "", reason: "options aren't covered" });
      continue;
    }
    const symbol = (cell(r, c.symbol) ?? "").toUpperCase().replace(/\s+/g, "");
    const date = dateCell(cell(r, c.date));
    const shares = Math.abs(parseAmount(cell(r, c.shares)) ?? NaN);
    if (!/^[A-Z][A-Z0-9.\-/]{0,9}$/.test(symbol) || !date || !(shares > 0)) {
      out.skipped.push({
        line,
        what: symbol || type,
        reason: "missing ticker, date or share count",
      });
      continue;
    }
    const price = parseAmount(cell(r, c.price));
    const amount = parseAmount(cell(r, c.amount));
    const fees = Math.abs(parseAmount(cell(r, c.fees)) ?? 0);
    const acct = cell(r, c.account) || account;
    if (side === "buy") {
      // Cost includes fees: amount (if given) already does.
      const total =
        amount != null ? Math.abs(amount) : price != null ? price * shares + fees : null;
      out.buys.push({
        symbol,
        account: acct,
        date,
        shares,
        price: total != null ? total / shares : null,
      });
    } else {
      sells++;
      const total =
        amount != null ? Math.abs(amount) : price != null ? price * shares - fees : null;
      if (total == null) {
        out.skipped.push({ line, what: symbol, reason: "no sale price or amount" });
        continue;
      }
      out.sales.push({
        symbol,
        account: acct,
        shares,
        acquired: null,
        sold: date,
        proceeds: total,
        cost: null,
        washDisallowed: 0,
        termHint: null,
      });
    }
  }
  if (sells)
    out.notes.push(
      `A trade history doesn't say what you paid for the ${sells} sale(s), so the lab matches each to your earliest buys of that stock (first in, first out, like most brokers). If your broker's Gains & Losses download is available, it's more exact.`,
    );
}

// ---------------------------------------------------------------------------
// Matching sales to buys, and wash sales

export interface WashMatch {
  buyId: string;
  date: string;
  shares: number;
  source: TaxBuy["source"];
}

/** A sale with its gain worked out, ready to report. */
export interface SaleLot {
  saleId: string;
  symbol: string;
  account: string;
  shares: number;
  acquired: string | null;
  sold: string;
  proceeds: number;
  cost: number | null;
  /** Proceeds minus cost, before any wash-sale adjustment. */
  gain: number;
  term: Term;
  /** How the term was decided. */
  termFrom: "dates" | "file" | "assumed";
  /** Where cost and date bought came from. */
  basisFrom: "file" | "matched" | "missing";
  /** Loss disallowed by the broker (from the file). */
  washReported: number;
  /** Loss the lab thinks is disallowed by a buy within 30 days that the broker didn't report. */
  washFound: number;
  washBuys: WashMatch[];
  /** Gain after wash-sale adjustments: what counts for tax. */
  taxGain: number;
}

/**
 * Splits sales whose cost isn't known across your earlier buys of the same
 * stock, oldest first (FIFO), and works out each lot's gain and term.
 * Buys in any account count, since your broker matches within an account
 * but a sale in one usually came from shares bought there: same-account buys
 * are used first.
 */
export function buildSaleLots(
  sales: readonly TaxSale[],
  buys: readonly TaxBuy[],
): {
  lots: SaleLot[];
  /** Buys (or parts of buys) used up by sales, by buy id. */
  used: Map<string, number>;
} {
  const used = new Map<string, number>();
  const left = (b: TaxBuy) => b.shares - (used.get(b.id) ?? 0);
  const lots: SaleLot[] = [];
  const sorted = [...sales].sort((a, b) => a.sold.localeCompare(b.sold));
  for (const s of sorted) {
    if (s.cost != null || s.acquired != null) {
      // Known lot: if a buy that day exists, note it as the lot itself so it isn't a wash replacement.
      if (s.acquired) {
        const own = buys.find(
          (b) => b.symbol === s.symbol && b.date === s.acquired && left(b) > 1e-9,
        );
        if (own) used.set(own.id, (used.get(own.id) ?? 0) + Math.min(left(own), s.shares));
      }
      lots.push(makeLot(s, s.shares, s.acquired, s.cost, s.proceeds, "file"));
      continue;
    }
    // Unknown cost: match against earlier buys, same account first, oldest first.
    const pool = buys
      .filter((b) => b.symbol === s.symbol && b.date <= s.sold && left(b) > 1e-9)
      .sort(
        (a, b) =>
          Number(b.account === s.account) - Number(a.account === s.account) ||
          a.date.localeCompare(b.date),
      );
    let need = s.shares;
    for (const b of pool) {
      if (need <= 1e-9) break;
      const take = Math.min(need, left(b));
      used.set(b.id, (used.get(b.id) ?? 0) + take);
      const share = take / s.shares;
      lots.push(
        makeLot(
          s,
          take,
          b.date,
          b.price != null ? b.price * take : null,
          s.proceeds * share,
          b.price != null ? "matched" : "missing",
        ),
      );
      need -= take;
    }
    if (need > 1e-9)
      lots.push(makeLot(s, need, null, null, s.proceeds * (need / s.shares), "missing"));
  }
  return { lots, used };
}

function makeLot(
  s: TaxSale,
  shares: number,
  acquired: string | null,
  cost: number | null,
  proceeds: number,
  basisFrom: SaleLot["basisFrom"],
): SaleLot {
  const share = s.shares > 0 ? shares / s.shares : 1;
  const term: Term = acquired ? termOf(acquired, s.sold) : (s.termHint ?? "short");
  const termFrom: SaleLot["termFrom"] = acquired ? "dates" : s.termHint ? "file" : "assumed";
  const gain = proceeds - (cost ?? 0);
  const washReported = s.washDisallowed * share;
  return {
    saleId: s.id,
    symbol: s.symbol,
    account: s.account,
    shares,
    acquired,
    sold: s.sold,
    proceeds,
    cost,
    gain,
    term,
    termFrom,
    basisFrom: cost == null ? "missing" : basisFrom,
    washReported,
    washFound: 0,
    washBuys: [],
    taxGain: gain + washReported,
  };
}

/**
 * The wash-sale rule: a loss doesn't count if you bought the same stock within
 * 30 days before or after selling it. The loss isn't gone; it's added to the
 * price paid for the new shares. Brokers only catch this inside one account;
 * the rule applies across all your accounts (IRAs too), and a stock award
 * vesting counts as buying. This finds the ones the broker didn't report.
 *
 * Each buy can replace shares in only one loss sale, earliest loss first.
 */
export function findWashSales(
  lots: SaleLot[],
  buys: readonly TaxBuy[],
  used: Map<string, number>,
): SaleLot[] {
  const spare = new Map<string, number>();
  for (const b of buys) spare.set(b.id, b.shares - (used.get(b.id) ?? 0));
  const out = lots.map((l) => ({ ...l, washBuys: [...l.washBuys] }));
  for (const l of out.sort((a, b) => a.sold.localeCompare(b.sold))) {
    const loss = -(l.gain + l.washReported);
    if (!(loss > 0.005) || l.cost == null) continue;
    const from = addDays(l.sold, -30);
    const to = addDays(l.sold, 30);
    let need = l.shares;
    let replaced = 0;
    for (const b of buys
      .filter((b) => b.symbol === l.symbol && b.date >= from && b.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date))) {
      if (need <= 1e-9) break;
      // Buys on the day the sold shares were bought are those shares themselves.
      if (l.acquired && b.date === l.acquired) continue;
      const avail = spare.get(b.id) ?? 0;
      if (avail <= 1e-9) continue;
      const take = Math.min(need, avail);
      spare.set(b.id, avail - take);
      need -= take;
      replaced += take;
      l.washBuys.push({ buyId: b.id, date: b.date, shares: take, source: b.source });
    }
    if (replaced > 0) {
      l.washFound = loss * Math.min(1, replaced / l.shares);
      l.taxGain = l.gain + l.washReported + l.washFound;
    }
  }
  return out.sort((a, b) => a.sold.localeCompare(b.sold) || a.symbol.localeCompare(b.symbol));
}

// ---------------------------------------------------------------------------
// Stock awards

export interface VestIncome {
  grantId: string;
  symbol: string;
  date: string;
  shares: number;
  /** Price per share used: the close on the vest day (or the day before), or today's price for future vests. */
  price: number | null;
  priceFrom: "close" | "today" | "typed" | null;
  /** Shares times price: counted as pay on your W-2. Also these shares' price paid. */
  income: number | null;
  status: "vested" | "upcoming";
}

/** Vests that fall in `year`, priced by `priceOn(symbol, date)` (null if the lab has no price). */
export function vestIncomeFor(
  grants: readonly {
    id: string;
    symbol: string;
    vests: readonly VestEvent[];
    manualPrice: number | null;
  }[],
  year: number,
  today: string,
  priceOn: (symbol: string, date: string) => number | null,
  latest: (symbol: string) => number | null,
): VestIncome[] {
  const rows: VestIncome[] = [];
  for (const g of grants)
    for (const v of g.vests) {
      if (!v.date.startsWith(`${year}-`)) continue;
      const vested = v.date <= today;
      let price: number | null = null;
      let priceFrom: VestIncome["priceFrom"] = null;
      if (vested) {
        price = priceOn(g.symbol, v.date);
        if (price != null) priceFrom = "close";
      }
      if (price == null) {
        price = latest(g.symbol);
        if (price != null) priceFrom = "today";
      }
      if (price == null && g.manualPrice != null) {
        price = g.manualPrice;
        priceFrom = "typed";
      }
      rows.push({
        grantId: g.id,
        symbol: g.symbol,
        date: v.date,
        shares: v.shares,
        price,
        priceFrom,
        income: price != null ? price * v.shares : null,
        status: vested ? "vested" : "upcoming",
      });
    }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

/** Vests already past, as buys (for wash-sale checks and matching sales of vested shares). */
export function vestBuys(
  grants: readonly { id: string; symbol: string; vests: readonly VestEvent[] }[],
  today: string,
  priceOn: (symbol: string, date: string) => number | null,
): TaxBuy[] {
  return grants.flatMap((g) =>
    g.vests
      .filter((v) => v.date <= today)
      .map((v) => ({
        id: `vest:${g.id}:${v.date}`,
        symbol: g.symbol,
        account: "Stock plan (RSUs)",
        date: v.date,
        shares: v.shares,
        price: priceOn(g.symbol, v.date),
        source: "vest" as const,
      })),
  );
}

// ---------------------------------------------------------------------------
// The estimate

export interface TaxProfile {
  filingStatus: FilingStatus;
  /** Your yearly pay before tax, not counting stock awards, or null if not given. */
  wages: number | null;
  /** State income tax rate on gains and stock-award pay. Pennsylvania is 3.07%. */
  stateRate: number;
  stateName: string;
  /** Losses carried in from earlier years (positive numbers). */
  carryover: { short: number; long: number };
  /** Count wash sales the lab found but the broker didn't report. */
  countFoundWashSales: boolean;
}

export const DEFAULT_TAX_PROFILE: TaxProfile = {
  filingStatus: "single",
  wages: null,
  stateRate: PA_RATE,
  stateName: "Pennsylvania",
  carryover: { short: 0, long: 0 },
  countFoundWashSales: true,
};

export function normalizeTaxProfile(raw: unknown): TaxProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<TaxProfile>;
  const num = (x: unknown, lo: number, hi: number) =>
    typeof x === "number" && Number.isFinite(x) ? Math.min(Math.max(x, lo), hi) : null;
  const statuses: FilingStatus[] = ["single", "married", "marriedSeparate", "headOfHousehold"];
  return {
    filingStatus: statuses.includes(r.filingStatus as FilingStatus)
      ? (r.filingStatus as FilingStatus)
      : DEFAULT_TAX_PROFILE.filingStatus,
    wages: num(r.wages, 0, 1e9),
    stateRate: num(r.stateRate, 0, 0.2) ?? DEFAULT_TAX_PROFILE.stateRate,
    stateName:
      typeof r.stateName === "string" && r.stateName.trim()
        ? r.stateName.trim().slice(0, 40)
        : DEFAULT_TAX_PROFILE.stateName,
    carryover: {
      short: num(r.carryover?.short, 0, 1e9) ?? 0,
      long: num(r.carryover?.long, 0, 1e9) ?? 0,
    },
    countFoundWashSales: r.countFoundWashSales !== false,
  };
}

/** Tax on `income` taxable income from a bracket list. */
export function bracketTax(income: number, brackets: readonly Bracket[]): number {
  let tax = 0;
  for (let i = 0; i < brackets.length; i++) {
    const lo = brackets[i]!.from;
    const hi = brackets[i + 1]?.from ?? Infinity;
    if (income <= lo) break;
    tax += (Math.min(income, hi) - lo) * brackets[i]!.rate;
  }
  return tax;
}

/** The ordinary rate on the next dollar of taxable income. */
export function marginalRate(income: number, brackets: readonly Bracket[]): number {
  let r = brackets[0]!.rate;
  for (const b of brackets) if (income >= b.from) r = b.rate;
  return r;
}

/**
 * Federal income tax with long-term gains taxed at their own rates, stacked on
 * top of ordinary income (the IRS "qualified dividends and capital gain tax
 * worksheet"), using the standard deduction.
 */
export function federalTax(
  ordinary: number,
  longTerm: number,
  status: FilingStatus,
  rules: TaxYearRules,
): number {
  const lt = Math.max(0, longTerm);
  const taxable = Math.max(0, ordinary + lt - rules.standardDeduction[status]);
  const ord = Math.max(0, taxable - lt);
  const pref = taxable - ord;
  const { fifteen, twenty } = rules.longTerm[status];
  const at0 = Math.max(0, Math.min(taxable, fifteen) - ord);
  const at20 = Math.max(0, taxable - Math.max(ord, twenty));
  const at15 = Math.max(0, pref - at0 - at20);
  return bracketTax(ord, rules.ordinary[status]) + at15 * 0.15 + at20 * 0.2;
}

export interface Netting {
  shortGains: number;
  shortLosses: number;
  longGains: number;
  longLosses: number;
  /** After carried-in losses. */
  netShort: number;
  netLong: number;
  /** What's taxed as ordinary income (net short-term gain), and at long-term rates. */
  taxedShort: number;
  taxedLong: number;
  /** Net loss taken off other income this year (up to $3,000). */
  lossDeduction: number;
  /** Losses left for next year. */
  carryForward: { short: number; long: number };
}

/** The Schedule D netting: short against short, long against long, then each other. */
export function netGains(
  lots: readonly Pick<SaleLot, "term" | "taxGain">[],
  carryover: { short: number; long: number },
  lossLimit: number,
): Netting {
  let shortGains = 0,
    shortLosses = 0,
    longGains = 0,
    longLosses = 0;
  for (const l of lots) {
    if (l.term === "short") {
      if (l.taxGain >= 0) shortGains += l.taxGain;
      else shortLosses -= l.taxGain;
    } else if (l.taxGain >= 0) longGains += l.taxGain;
    else longLosses -= l.taxGain;
  }
  const st = shortGains - shortLosses - carryover.short;
  const lt = longGains - longLosses - carryover.long;
  const net = st + lt;
  let taxedShort = 0,
    taxedLong = 0,
    lossDeduction = 0;
  const carryForward = { short: 0, long: 0 };
  if (net >= 0) {
    if (st < 0) taxedLong = net;
    else if (lt < 0) taxedShort = net;
    else {
      taxedShort = st;
      taxedLong = lt;
    }
  } else {
    lossDeduction = Math.min(lossLimit, -net);
    if (st < 0 && lt < 0) {
      const fromShort = Math.min(-st, lossDeduction);
      carryForward.short = -st - fromShort;
      carryForward.long = -lt - (lossDeduction - fromShort);
    } else if (st < 0) carryForward.short = -net - lossDeduction;
    else carryForward.long = -net - lossDeduction;
  }
  return {
    shortGains,
    shortLosses,
    longGains,
    longLosses,
    netShort: st,
    netLong: lt,
    taxedShort,
    taxedLong,
    lossDeduction,
    carryForward,
  };
}

export interface TaxEstimate {
  year: number;
  rulesYear: number;
  borrowedRules: boolean;
  needsWages: boolean;
  netting: Netting;
  vestIncome: number;
  /** Federal tax with nothing but your pay. */
  fedBase: number;
  /** Extra federal income tax from stock awards vesting. */
  fedFromVests: number;
  /** What employers usually withhold on vests (22%, 37% above $1M). */
  withheldOnVests: number;
  /** fedFromVests minus withheld: positive means you may owe this at filing. */
  vestGap: number;
  /** Extra federal income tax from sales (after netting), excluding NIIT. */
  fedFromSales: number;
  niit: number;
  stateFromSales: number;
  stateFromVests: number;
  /** Ordinary rate on the next dollar and the long-term rate on the next dollar of gain. */
  marginal: { ordinary: number; longTerm: number };
  /** Everything your investments add: federal from sales + NIIT + state on sales. */
  totalFromSales: number;
}

/**
 * Rough extra tax from investments in one year: the tax with them minus the
 * tax without them, so it doesn't matter what else is on the return. Uses the
 * standard deduction and ignores dividends, credits and AMT.
 */
export function estimateInvestmentTax(
  year: number,
  profile: TaxProfile,
  lots: readonly SaleLot[],
  vestIncome: number,
): TaxEstimate {
  const { rules, borrowed } = rulesFor(year);
  const st = profile.filingStatus;
  const counted = lots.map((l) => ({
    term: l.term,
    taxGain: profile.countFoundWashSales ? l.taxGain : l.taxGain - l.washFound,
  }));
  const netting = netGains(counted, profile.carryover, rules.lossLimit[st]);
  const wages = profile.wages ?? 0;
  const fedBase = federalTax(wages, 0, st, rules);
  const withVests = federalTax(wages + vestIncome, 0, st, rules);
  const ordinaryAll = wages + vestIncome + netting.taxedShort - netting.lossDeduction;
  const withAll = federalTax(ordinaryAll, netting.taxedLong, st, rules);
  const nii = Math.max(0, netting.taxedShort + netting.taxedLong);
  const magi = ordinaryAll + netting.taxedLong;
  const niit = rules.niitRate * Math.min(nii, Math.max(0, magi - rules.niitThreshold[st]));
  const sw = rules.supplementalWithholding;
  const withheldOnVests =
    Math.min(vestIncome, 1_000_000) * sw.rate +
    Math.max(0, vestIncome - 1_000_000) * sw.overMillionRate;
  const fedFromVests = withVests - fedBase;
  const fedFromSales = withAll - withVests;
  // State (Pennsylvania-style): gains and losses for the year net to a floor of
  // zero, no carryover, no short/long difference.
  const yearNet = counted.reduce((s, l) => s + l.taxGain, 0);
  const stateFromSales = Math.max(0, yearNet) * profile.stateRate;
  const stateFromVests = vestIncome * profile.stateRate;
  const taxableAll = Math.max(0, ordinaryAll + netting.taxedLong - rules.standardDeduction[st]);
  const ltTaxable = Math.max(0, taxableAll);
  const { fifteen, twenty } = rules.longTerm[st];
  return {
    year,
    rulesYear: rules.year,
    borrowedRules: borrowed,
    needsWages: profile.wages == null,
    netting,
    vestIncome,
    fedBase,
    fedFromVests,
    withheldOnVests,
    vestGap: fedFromVests - withheldOnVests,
    fedFromSales,
    niit,
    stateFromSales,
    stateFromVests,
    marginal: {
      ordinary: marginalRate(
        Math.max(0, ordinaryAll - rules.standardDeduction[st]),
        rules.ordinary[st],
      ),
      longTerm: ltTaxable >= twenty ? 0.2 : ltTaxable >= fifteen ? 0.15 : 0,
    },
    totalFromSales: fedFromSales + niit + stateFromSales,
  };
}

// ---------------------------------------------------------------------------
// Warnings before you sell

export interface WashWatch {
  symbol: string;
  /** Why selling at a loss right now would be a problem. */
  reason: "recent-buy" | "upcoming-vest";
  date: string;
  /** Until (inclusive) a loss sale would be caught. */
  until: string;
  /** From (inclusive). */
  from: string;
  shares: number;
}

/**
 * For stocks you hold at a loss: buys in the last 30 days, and stock award
 * vests in the next 30, would turn a loss sale today into a wash sale.
 */
export function washWatch(
  losers: readonly string[],
  buys: readonly Pick<TaxBuy, "symbol" | "date" | "shares">[],
  upcomingVests: readonly { symbol: string; date: string; shares: number }[],
  today: string,
): WashWatch[] {
  const set = new Set(losers);
  const out: WashWatch[] = [];
  for (const b of buys)
    if (set.has(b.symbol) && b.date <= today && b.date >= addDays(today, -30))
      out.push({
        symbol: b.symbol,
        reason: "recent-buy",
        date: b.date,
        from: b.date,
        until: addDays(b.date, 30),
        shares: b.shares,
      });
  for (const v of upcomingVests)
    if (set.has(v.symbol) && v.date > today && v.date <= addDays(today, 60))
      out.push({
        symbol: v.symbol,
        reason: "upcoming-vest",
        date: v.date,
        from: addDays(v.date, -30),
        until: addDays(v.date, 30),
        shares: v.shares,
      });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Export

const csvCell = (v: string | number | null) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const mdy = (d: string | null) =>
  d ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}` : "VARIOUS";
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One row per lot in the layout of IRS Form 8949: description, dates, proceeds,
 * cost, adjustment code and amount (W for wash sale), gain. Short term first.
 */
export function form8949Csv(lots: readonly SaleLot[], countFound = true): string {
  const head = [
    "Part",
    "Description of property",
    "Date acquired",
    "Date sold",
    "Proceeds",
    "Cost or other basis",
    "Adjustment code",
    "Adjustment amount",
    "Gain or loss",
    "Account",
    "Notes",
  ];
  const rows = [...lots]
    .sort((a, b) =>
      a.term === b.term ? a.sold.localeCompare(b.sold) : a.term === "short" ? -1 : 1,
    )
    .map((l) => {
      const wash = l.washReported + (countFound ? l.washFound : 0);
      const notes = [
        l.basisFrom === "missing" ? "price paid unknown, counted as 0" : "",
        l.basisFrom === "matched" ? "price paid matched to earliest buys (FIFO)" : "",
        l.termFrom === "assumed" ? "date bought unknown, assumed short term" : "",
        l.washFound > 0 && countFound ? "wash sale found by Strategy Lab, not on broker form" : "",
      ]
        .filter(Boolean)
        .join("; ");
      return [
        l.term === "short" ? "I (short term)" : "II (long term)",
        `${+l.shares.toFixed(4)} sh ${l.symbol}`,
        mdy(l.acquired),
        mdy(l.sold),
        r2(l.proceeds),
        l.cost != null ? r2(l.cost) : 0,
        wash > 0.005 ? "W" : "",
        wash > 0.005 ? r2(wash) : "",
        r2(l.gain + wash),
        l.account,
        notes,
      ];
    });
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

/**
 * Accounts where selling isn't taxed (IRAs, 401(k)s, HSAs), judged by name.
 * Their sales are left out of the estimate, but their buys still count for
 * wash sales: a loss replaced inside an IRA is lost for good.
 */
export function isTaxSheltered(account: string): boolean {
  return /\b(ira|roth|401\s?\(?k\)?|403\s?\(?b\)?|457|hsa|sep|simple ira|retirement|rollover)\b/i.test(
    account,
  );
}
