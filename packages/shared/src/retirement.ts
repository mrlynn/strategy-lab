/**
 * Retirement accounts: IRAs, 401(k)s, annuities and the like. They arrive as
 * statements (usually a quarterly PDF), not as a list of tickers, so each one
 * is kept as a dated snapshot: what the account was worth on the statement
 * date and what it held. Funds inside them that have a ticker can be valued
 * every day from stored prices; everything else keeps the statement's value
 * until the next statement.
 *
 * Real statements hold a name, address and account number. Only the numbers
 * the person checks on the review screen are saved, in the local database,
 * and account numbers are cut to their last four digits.
 */

import { findDate } from "./rsu";

export const RETIREMENT_ACCOUNT_TYPES = {
  "traditional-ira": {
    label: "Traditional IRA",
    short: "Taxed when you take money out, not when you put it in.",
  },
  "roth-ira": {
    label: "Roth IRA",
    short: "Taxed before it goes in; growth and withdrawals in retirement are tax-free.",
  },
  "rollover-ira": {
    label: "Rollover IRA",
    short: "A traditional IRA holding money moved from an old employer's plan.",
  },
  "sep-ira": { label: "SEP IRA", short: "A traditional IRA for the self-employed." },
  "simple-ira": { label: "SIMPLE IRA", short: "A small employer's retirement plan." },
  "401k": {
    label: "401(k)",
    short: "Your employer's plan, usually taxed when you take money out.",
  },
  "roth-401k": { label: "Roth 401(k)", short: "An employer plan taxed before it goes in." },
  "403b": { label: "403(b)", short: "Like a 401(k), for schools, hospitals and charities." },
  "457b": { label: "457(b)", short: "Like a 401(k), for state and local government workers." },
  pension: { label: "Pension", short: "A promised income from an employer." },
  annuity: {
    label: "Annuity (not in an IRA)",
    short: "A contract with an insurance company, taxed only on growth when taken out.",
  },
  hsa: { label: "HSA", short: "A health savings account, often invested for later." },
  other: { label: "Other", short: "Any other retirement savings." },
} as const;

export type RetirementAccountType = keyof typeof RETIREMENT_ACCOUNT_TYPES;
export const RETIREMENT_ACCOUNT_TYPE_KEYS = Object.keys(
  RETIREMENT_ACCOUNT_TYPES,
) as RetirementAccountType[];

/** How an annuity "segment" turns the index's move into your result. */
export type SegmentType = "standard" | "step-up" | "dual-direction" | "dual-step-up" | "other";

export const SEGMENT_TYPES: Record<SegmentType, { label: string; plain: string }> = {
  standard: {
    label: "Standard",
    plain: "You get the index's gain, up to the cap. Small losses are absorbed by the buffer.",
  },
  "step-up": {
    label: "Step Up",
    plain:
      "If the index is flat or up at the end, you get the full cap rate, however small the gain. Small losses are absorbed by the buffer.",
  },
  "dual-direction": {
    label: "Dual Direction",
    plain:
      "Gains up to the cap. A small loss, within the buffer, is turned into a gain of the same size.",
  },
  "dual-step-up": {
    label: "Dual Step Up",
    plain:
      "You get the full cap rate if the index ends up, flat, or down by no more than the buffer.",
  },
  other: { label: "Other", plain: "A segment type the lab doesn't know how to work out." },
};

/** One piece of an index-linked ("structured" or "buffered") annuity. */
export interface Segment {
  /** The market index it follows, such as "S&P 500". */
  index: string;
  type: SegmentType;
  /** Length from start to maturity, in years. */
  years: number | null;
  /** Fraction of a fall the insurer absorbs, e.g. 0.1 for a -10% buffer. */
  buffer: number | null;
  /** Most you can earn over the whole segment, e.g. 0.12. Null if not known. */
  cap: number | null;
  /** End date, YYYY-MM-DD. */
  maturity: string | null;
  /** Start date, YYYY-MM-DD. */
  startDate: string | null;
  /** The index level on the start date. */
  startIndexValue: number | null;
  /** Money put into this segment. */
  invested: number | null;
}

export type PositionKind = "segment" | "fund" | "cash" | "other";

export interface RetirementPosition {
  name: string;
  kind: PositionKind;
  /** Value on the statement date. */
  value: number;
  /** A ticker, for funds that trade (then prices can update it daily). */
  symbol: string | null;
  shares: number | null;
  segment: Segment | null;
}

export interface RetirementAccount {
  id: string;
  name: string;
  provider: string | null;
  accountType: RetirementAccountType;
  /** The product's name, such as "Structured Capital Strategies PLUS 21". */
  product: string | null;
  /** True for insurance annuities. */
  isAnnuity: boolean;
  /** Last four digits only, e.g. "••1234". */
  numberMasked: string | null;
  updatedAt: string;
}

export interface RetirementStatement {
  id: string;
  accountId: string;
  /** The statement's "as of" date (end of period), YYYY-MM-DD. */
  asOf: string;
  periodStart: string | null;
  /** Total account value on asOf. */
  value: number;
  /** What you'd get if you closed it that day, after surrender charges. */
  cashValue: number | null;
  /** Everything you've put in, if the statement says. */
  contributionsTotal: number | null;
  contributionsPeriod: number | null;
  positions: RetirementPosition[];
  fileName: string | null;
  source: "pdf" | "manual";
  createdAt: string;
}

/** What the review screen edits before anything is saved. */
export interface StatementDraft {
  provider: string | null;
  accountType: RetirementAccountType;
  product: string | null;
  isAnnuity: boolean;
  numberMasked: string | null;
  asOf: string | null;
  periodStart: string | null;
  value: number | null;
  cashValue: number | null;
  contributionsTotal: number | null;
  contributionsPeriod: number | null;
  positions: RetirementPosition[];
}

export function emptyDraft(): StatementDraft {
  return {
    provider: null,
    accountType: "traditional-ira",
    product: null,
    isAnnuity: false,
    numberMasked: null,
    asOf: null,
    periodStart: null,
    value: null,
    cashValue: null,
    contributionsTotal: null,
    contributionsPeriod: null,
    positions: [],
  };
}

// ---------------------------------------------------------------------------
// Annuity segment maths

/**
 * What a segment pays at maturity for a given index move, from the
 * statement's and prospectus's definitions. `indexReturn` is the index's
 * change from start to maturity (0.05 = up 5%). Fees are ignored.
 */
export function segmentRate(seg: Pick<Segment, "type" | "buffer" | "cap">, indexReturn: number) {
  const buffer = seg.buffer ?? 0;
  const cap = seg.cap;
  const r = indexReturn;
  const lossPastBuffer = r < -buffer ? r + buffer : 0;
  switch (seg.type) {
    case "standard":
      return r >= 0 ? (cap == null ? r : Math.min(r, cap)) : lossPastBuffer;
    case "step-up":
      if (cap == null) return null;
      return r >= 0 ? cap : lossPastBuffer;
    case "dual-direction":
      if (r >= 0) return cap == null ? r : Math.min(r, cap);
      return r >= -buffer ? -r : lossPastBuffer;
    case "dual-step-up":
      if (cap == null) return null;
      return r >= -buffer ? cap : lossPastBuffer;
    default:
      return null;
  }
}

export const SCENARIO_MOVES = [-0.3, -0.15, -0.05, 0, 0.05, 0.15, 0.3] as const;

/** The segment's result for a handful of index moves, for a small table. */
export function segmentScenarios(seg: Segment, moves: readonly number[] = SCENARIO_MOVES) {
  return moves.map((move) => {
    const rate = segmentRate(seg, move);
    return {
      move,
      rate,
      dollars: rate != null && seg.invested != null ? seg.invested * (1 + rate) : null,
    };
  });
}

function pctText(x: number, digits = 0): string {
  const v = Math.abs(x * 100);
  return `${v.toFixed(digits).replace(/\.0+$/, "")}%`;
}

function longDate(d: string): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Two or three plain sentences about one segment, with its own numbers. */
export function explainSegment(seg: Segment): string[] {
  const out: string[] = [];
  const idx = seg.index || "the index";
  const yrs = seg.years ? `${seg.years} year${seg.years === 1 ? "" : "s"}` : "its term";
  const buf = seg.buffer != null ? pctText(seg.buffer) : null;
  const cap = seg.cap != null ? pctText(seg.cap, 1) : null;
  out.push(
    `This money follows the ${idx} for ${yrs}. What you get is settled only at the end${seg.maturity ? ` (${longDate(seg.maturity)})` : ""}, based on how far the ${idx} moved since the start.`,
  );
  switch (seg.type) {
    case "standard":
      out.push(
        cap
          ? `If it goes up, you get the same gain, but no more than ${cap} in total.`
          : "If it goes up, you get the same gain, up to a cap the statement didn't show.",
      );
      break;
    case "step-up":
      out.push(
        cap
          ? `If it ends flat or up by any amount, you get ${cap}: even a 1% rise pays ${cap}, and a 40% rise still pays ${cap}.`
          : "If it ends flat or up, you get a fixed rate (the cap), whatever the size of the rise.",
      );
      break;
    case "dual-direction":
      out.push(
        `If it goes up, you get the gain${cap ? ` up to ${cap}` : ""}. If it falls a little${buf ? ` (no more than ${buf})` : ""}, the fall is turned into a gain of the same size.`,
      );
      break;
    case "dual-step-up":
      out.push(
        cap
          ? `If it ends up, flat, or down by no more than ${buf ?? "the buffer"}, you get ${cap}.`
          : "If it ends up, flat, or down by no more than the buffer, you get a fixed rate.",
      );
      break;
    default:
      break;
  }
  if (buf)
    out.push(
      `If it falls, the insurance company absorbs the first ${buf} of the fall. Past that you lose the rest: a ${pctText((seg.buffer ?? 0) + 0.1)} fall costs you 10%.`,
    );
  return out;
}

// ---------------------------------------------------------------------------
// Reading statement text

export function parseMoney(s: string): number | null {
  const t = s.trim();
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t);
  const n = Number(t.replace(/[()$,\s-]/g, ""));
  if (!t || !Number.isFinite(n)) return null;
  return neg ? -n : n;
}

const MONEY_RE = /\(?-?\$\s?[\d,]+(?:\.\d{1,2})?\)?/g;

function moneysIn(line: string): number[] {
  return [...line.matchAll(MONEY_RE)].map((m) => parseMoney(m[0])!).filter((n) => n != null);
}

/** Keep only the last four digits of an account or contract number. */
export function maskAccountNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return null;
  return `••${digits.slice(-4)}`;
}

const PROVIDERS = [
  "Equitable",
  "Fidelity",
  "Vanguard",
  "Charles Schwab",
  "Schwab",
  "TIAA",
  "Empower",
  "Principal",
  "Prudential",
  "Lincoln Financial",
  "Jackson National",
  "Allianz",
  "Nationwide",
  "John Hancock",
  "Voya",
  "Transamerica",
  "MetLife",
  "Brighthouse",
  "Ameriprise",
  "Merrill",
  "Morgan Stanley",
  "T. Rowe Price",
  "E*TRADE",
  "Pacific Life",
  "Athene",
  "Corebridge",
  "Ascensus",
  "Guideline",
  "Betterment",
  "Wealthfront",
];

function findProvider(text: string): string | null {
  for (const p of PROVIDERS) {
    const re = new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    if (re.test(text)) return p === "Schwab" ? "Charles Schwab" : p;
  }
  return null;
}

export function findAccountType(text: string): RetirementAccountType | null {
  const t = text.replace(/\s+/g, " ");
  if (/Roth\s*401\s*\(?k\)?/i.test(t)) return "roth-401k";
  if (/Roth\s+IRA/i.test(t)) return "roth-ira";
  if (/Rollover\s+IRA/i.test(t)) return "rollover-ira";
  if (/\bSEP[\s-]+IRA/i.test(t)) return "sep-ira";
  if (/\bSIMPLE[\s-]+IRA/i.test(t)) return "simple-ira";
  if (/Traditional\s+IRA|\bIRA\b/.test(t)) return "traditional-ira";
  if (/\b401\s*\(\s*k\s*\)|\b401k\b/i.test(t)) return "401k";
  if (/\b403\s*\(\s*b\s*\)|\b403b\b/i.test(t)) return "403b";
  if (/\b457\s*\(\s*b\s*\)|\b457b?\b/i.test(t)) return "457b";
  if (/health savings account|\bHSA\b/.test(t)) return "hsa";
  if (/pension/i.test(t)) return "pension";
  if (/annuity/i.test(t)) return "annuity";
  return null;
}

const SEGMENT_NAME_RE =
  /^(.*?)\s+(?:(Dual\s+Step\s+Up|Dual\s+Direction|Step\s+Up|Standard)\s+)?(\d{1,2})\s*-?\s*(?:Years?|Yrs?)\b\.?\s+-?\s*(\d{1,2}(?:\.\d+)?)\s*%\s*(?:Buffer|Buff|Bufr)?\s*(.*)$/i;

/** "S&P 500 Standard 6 Year -10% Buffer July 01, 2032" → its parts. */
export function parseSegmentName(
  name: string,
): Omit<Segment, "cap" | "startDate" | "startIndexValue" | "invested"> | null {
  const m = name.replace(/\s+/g, " ").trim().match(SEGMENT_NAME_RE);
  if (!m) return null;
  const kind = (m[2] ?? "").toLowerCase().replace(/\s+/g, " ");
  const type: SegmentType =
    kind === "dual step up"
      ? "dual-step-up"
      : kind === "dual direction"
        ? "dual-direction"
        : kind === "step up"
          ? "step-up"
          : "standard";
  const rest = m[5]!.trim();
  return {
    index: m[1]!.trim(),
    type,
    years: Number(m[3]),
    buffer: Number(m[4]) / 100,
    maturity: rest ? (findDate(rest)?.date ?? null) : null,
  };
}

function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9%]/g, "");
}

function columns(line: string): string[] {
  return line
    .trim()
    .split(/\s{3,}/)
    .filter(Boolean);
}

function indent(line: string): number {
  return line.length - line.trimStart().length;
}

/** The first money amount on the first line whose label matches. */
function amountAfter(
  lines: string[],
  labels: RegExp[],
): { value: number; which: "first" | "last"; all: number[] } | null {
  for (const re of labels) {
    for (const line of lines) {
      if (!re.test(line)) continue;
      const ms = moneysIn(line);
      if (ms.length) return { value: ms[0]!, which: "first", all: ms };
    }
  }
  return null;
}

export interface ReadResult {
  draft: StatementDraft;
  /** Fields this reader filled in (the rest may come from the AI or by hand). */
  found: (keyof StatementDraft)[];
  /** "equitable-scs" when the annuity layout was recognised. */
  layout: string | null;
}

/**
 * Pulls what it can out of a statement's text, laid out in lines with three
 * or more spaces between columns. It knows common labels ("Total Account
 * Value", "Contributions", "Cash Value") and the layout of Equitable's
 * Structured Capital Strategies quarterly statement. Anything it can't find
 * stays empty, for the local AI or the review screen to fill.
 */
export function readStatementText(text: string): ReadResult {
  const lines = text.split(/\r?\n/);
  const flat = text.replace(/\s+/g, " ");
  const draft = emptyDraft();
  const found = new Set<keyof StatementDraft>();
  const set = <K extends keyof StatementDraft>(k: K, v: StatementDraft[K] | null | undefined) => {
    if (v == null || (typeof v === "number" && !Number.isFinite(v))) return;
    draft[k] = v as StatementDraft[K];
    found.add(k);
  };

  set(
    "provider",
    findProvider(flat) ?? (/Structured Capital Strategies/i.test(flat) ? "Equitable" : null),
  );
  set("accountType", findAccountType(flat));
  if (/annuity/i.test(flat)) set("isAnnuity", true);

  // Account / contract number.
  const num = flat.match(
    /(?:Contract|Account|Policy|Certificate|Plan)\s*(?:Number|No\.?|#)\s*:?\s*([A-Z0-9*•][A-Z0-9*• -]{3,24}\d)/i,
  );
  set("numberMasked", maskAccountNumber(num?.[1]));

  // Product name: "Contract Type: ..." or "Product: ..." plus wrapped lines.
  const pi = lines.findIndex((l) => /(Contract Type|Product Name|Product|Plan Name)\s*:/i.test(l));
  if (pi >= 0) {
    const first = lines[pi]!.replace(
      /.*?(Contract Type|Product Name|Product|Plan Name)\s*:\s*/i,
      "",
    );
    const parts = [columns(first)[0] ?? ""];
    for (let i = pi + 1; i < Math.min(lines.length, pi + 3); i++) {
      const c = columns(lines[i]!);
      if (c.length !== 1 || /:/.test(c[0]!) || c[0]!.length > 40) break;
      parts.push(c[0]!);
    }
    const product = parts
      .join(" ")
      .replace(
        /\((?:Traditional|Roth|Rollover|SEP|SIMPLE)?\s*IRA\)|\(NQ\)|\(Non-?Qualified\)/gi,
        "",
      )
      .replace(/[®™]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (product) set("product", product);
  }

  // Statement period.
  const D = String.raw`([A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})`;
  const SEP = String.raw`\s*(?:-|–|—|to|through)\s*`;
  const range =
    flat.match(
      new RegExp(
        String.raw`(?:Statement Period|Period|For the period|from)\s*:?\s*` + D + SEP + D,
        "i",
      ),
    ) ?? flat.match(new RegExp(D + SEP + D, "i"));
  if (range) {
    set("periodStart", findDate(range[1]!)?.date);
    set("asOf", findDate(range[2]!)?.date);
  } else {
    const asOf = flat.match(
      /as of\s*:?\s*([A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})/i,
    );
    if (asOf) set("asOf", findDate(asOf[1]!)?.date);
  }

  const total = amountAfter(lines, [
    /Total Annuity Account Value/i,
    /Current Total Account Value/i,
    /Total Account Value/i,
    /Ending (?:Account )?(?:Balance|Value)/i,
    /Balance (?:on|as of)\b/i,
    /Total Account Balance/i,
    /Your Account Balance/i,
    /Total Value/i,
    /Account Value/i,
  ]);
  if (total) set("value", total.value);
  const cash = amountAfter(lines, [/Cash Surrender Value/i, /Surrender Value/i, /^\s*Cash Value/i]);
  if (cash) set("cashValue", cash.value);
  const contrib = amountAfter(lines, [/^\s*(?:Total )?Contributions\b/i]);
  if (contrib) {
    set("contributionsPeriod", contrib.all[0]);
    // The last column on a "Quarter / Year-to-date / Since purchase" row.
    if (contrib.all.length >= 2 || /since (?:purchase|inception)/i.test(flat))
      set("contributionsTotal", contrib.all.at(-1));
  }

  const segments = readEquitableSegments(lines);
  let layout: string | null = null;
  if (segments.length) {
    layout = "equitable-scs";
    set("isAnnuity", true);
    set("positions", segments);
  }
  return { draft, found: [...found], layout };
}

/** The segment tables of an Equitable Structured Capital Strategies statement. */
function readEquitableSegments(lines: string[]): RetirementPosition[] {
  // 1. "Account Summary": name + interim value, names wrapping onto the next line.
  const start = lines.findIndex((l) =>
    /Structured Investment Option:\s*Segment Interim Value/i.test(l),
  );
  if (start < 0) return [];
  const items: { name: string; value: number }[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s*Total\b/i.test(line)) break;
    if (!line.trim()) continue;
    const ms = moneysIn(line);
    const textPart = line.replace(MONEY_RE, " ").replace(/\s+/g, " ").trim();
    if (ms.length) items.push({ name: textPart, value: ms[0]! });
    else if (items.length) items.at(-1)!.name += ` ${textPart}`;
  }

  // 2. Segment list: invested, cap rate and interim value per segment.
  const details: { name: string; invested: number; cap: number; interim: number }[] = [];
  const rowRe = /^(.*?)\s*\$([\d,]+\.\d{2})\s+([\d,.]+)\s*%\s+\$([\d,]+\.\d{2})/;
  let inList = false;
  let wrapping = false;
  for (const line of lines) {
    if (/Current List of All Active Segments/i.test(line)) inList = true;
    if (!inList) continue;
    if (/Total Segment Interim Value/i.test(line)) {
      inList = false;
      continue;
    }
    const m = line.match(rowRe);
    if (!line.trim()) {
      // A blank line ends a name that wraps; what follows is something else.
      wrapping = false;
      continue;
    }
    if (m) {
      wrapping = true;
      details.push({
        name: m[1]!.trim(),
        invested: parseMoney(m[2]!)!,
        cap: Number(m[3]!.replace(/,/g, "")) / 100,
        interim: parseMoney(m[4]!)!,
      });
    } else if (wrapping && details.length && indent(line) < 12) {
      const first = columns(line)[0]!;
      if (!/^(Structured|Investment Option|Segment|Current|Interim|Value|Maturity)/i.test(first))
        details.at(-1)!.name += ` ${first}`;
    }
  }

  // 3. Index level and start date per segment.
  const starts: { name: string; level: number; date: string | null }[] = [];
  const idxRe = /^(.*?)\s{2,}([\d,]+\.\d+)\s{2,}([A-Za-z]{3,9}\.? \d{1,2},? \d{4})\s*$/;
  for (const line of lines) {
    const m = line.trim().match(idxRe);
    if (m && parseSegmentName(m[1]!))
      starts.push({
        name: m[1]!.trim(),
        level: Number(m[2]!.replace(/,/g, "")),
        date: findDate(m[3]!)?.date ?? null,
      });
  }

  return items.map((it) => {
    const name = it.name.replace(/\s+/g, " ").trim();
    const key = normName(name);
    const d = details.find((x) => normName(x.name) === key);
    const s = starts.find((x) => normName(x.name) === key);
    const p = parseSegmentName(name);
    return {
      name,
      kind: "segment" as const,
      value: it.value,
      symbol: null,
      shares: null,
      segment: p
        ? {
            ...p,
            cap: d?.cap ?? null,
            startDate: s?.date ?? null,
            startIndexValue: s?.level ?? null,
            invested: d?.invested ?? null,
          }
        : null,
    };
  });
}

/**
 * Which numbers in a draft don't appear anywhere in the statement's text,
 * so the review screen can flag what the AI may have made up.
 */
export function unseenNumbers(draft: StatementDraft, text: string): string[] {
  const hay = text.replace(/[\s$]/g, "");
  const seen = (n: number | null) => {
    if (n == null) return true;
    const a = Math.abs(n);
    const fixed = a.toFixed(2);
    const comma = a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const whole = a.toLocaleString("en-US", { maximumFractionDigits: 0 });
    return (
      hay.includes(fixed) ||
      hay.includes(comma) ||
      (Number.isInteger(a) && (hay.includes(whole) || hay.includes(String(a))))
    );
  };
  const out: string[] = [];
  const check = (label: string, n: number | null) => !seen(n) && out.push(label);
  check("value", draft.value);
  check("cashValue", draft.cashValue);
  check("contributionsTotal", draft.contributionsTotal);
  check("contributionsPeriod", draft.contributionsPeriod);
  draft.positions.forEach((p, i) => {
    check(`positions.${i}.value`, p.value);
    if (p.shares != null)
      check(`positions.${i}.shares`, Number(p.shares.toFixed(3)) === p.shares ? p.shares : null);
    if (p.symbol && !new RegExp(`\\b${p.symbol.replace(/[^A-Z0-9.]/gi, "")}\\b`).test(text))
      out.push(`positions.${i}.symbol`);
  });
  return out;
}

/**
 * Fills the gaps in what the text reader found with what the AI read. The
 * reader wins wherever it found something; AI positions are used only when
 * the reader found none.
 */
export function mergeDrafts(read: ReadResult, ai: Partial<StatementDraft> | null): StatementDraft {
  if (!ai) return read.draft;
  const out: StatementDraft = { ...read.draft };
  const keys = Object.keys(out) as (keyof StatementDraft)[];
  for (const k of keys) {
    if (read.found.includes(k)) continue;
    const v = ai[k];
    if (v == null) continue;
    if (k === "positions" && Array.isArray(v) && !v.length) continue;
    (out as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The market index each segment follows, and a fund that tracks it closely.

const INDEX_STAND_INS: [RegExp, string][] = [
  [/S&P\s*500/i, "SPY"],
  [/NASDAQ\s*-?\s*100/i, "QQQ"],
  [/Russell\s*2000/i, "IWM"],
  [/MSCI\s*EAFE/i, "EFA"],
  [/MSCI\s*EM|Emerging/i, "EEM"],
  [/EURO\s*STOXX\s*50/i, "FEZ"],
  [/Dow|DJIA/i, "DIA"],
];

/** An ETF that tracks the index, for a rough "how is it doing" between statements. */
export function indexStandIn(index: string): string | null {
  for (const [re, sym] of INDEX_STAND_INS) if (re.test(index)) return sym;
  return null;
}

/** Days between two YYYY-MM-DD dates. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Turning a PDF's positioned text into lines

export interface PdfTextItem {
  str: string;
  /** From the left edge, in points. */
  x: number;
  /** From the bottom edge, in points. */
  y: number;
  width: number;
  fontSize: number;
}

/**
 * Rebuilds readable lines from a PDF's text pieces, roughly the way
 * `pdftotext -layout` does: pieces at the same height form a line, placed at
 * a column that follows their position, so table columns end up separated
 * by three or more spaces.
 */
export function layoutLines(pages: PdfTextItem[][]): string {
  const POINTS_PER_CHAR = 4;
  const out: string[] = [];
  for (const page of pages) {
    const items = page.filter((it) => it.str.trim());
    const rows: { y: number; items: PdfTextItem[] }[] = [];
    for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const tol = Math.max(2, it.fontSize * 0.35);
      const row = rows.find((r) => Math.abs(r.y - it.y) <= tol);
      if (row) row.items.push(it);
      else rows.push({ y: it.y, items: [it] });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      let line = "";
      let lastEnd = -Infinity;
      for (const it of row.items.sort((a, b) => a.x - b.x)) {
        const text = it.str.replace(/\s+/g, " ");
        const gap = it.x - lastEnd;
        const col = Math.round(it.x / POINTS_PER_CHAR);
        if (!line) line = " ".repeat(Math.max(0, col));
        else if (gap > it.fontSize * 0.9) line += " ".repeat(Math.max(3, col - line.length));
        else if (gap > it.fontSize * 0.15 && !line.endsWith(" ") && !text.startsWith(" "))
          line += " ";
        line += text;
        lastEnd = it.x + it.width;
      }
      out.push(line.trimEnd());
    }
    out.push("");
  }
  return out.join("\n");
}
