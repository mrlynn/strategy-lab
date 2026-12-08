/**
 * News about a company, from free sources, with a local AI's plain-English
 * reading of what each item could mean for the stock.
 *
 * Sources:
 * - Benzinga news through Alpaca's free market data API (the same keys the
 *   app already uses for prices). Headlines, summaries and usually the full
 *   article, tagged with tickers, back to 2015. Company press releases (PR
 *   Newswire, Business Wire, GlobeNewswire) show up here too.
 * - SEC EDGAR, the government's filing system. Official and free: 8-K "big
 *   event" reports, quarterly and yearly reports, share sales (offerings),
 *   big-holder reports, and Form 4 insider trades.
 *
 * The AI never recommends buying or selling. It gives a "leaning" (does this
 * look good or bad for the stock?), how sure it is, and the case against.
 */

export type NewsSource = "benzinga" | "sec";

/** What kind of item it is, for filters and icons. */
export type NewsKind = "article" | "filing" | "insider";

/** Positive / negative for the stock, as the AI reads it. */
export type Leaning = "positive" | "negative" | "mixed" | "neutral";
export type Strength = "small" | "moderate" | "large";
export type Horizon = "days" | "months" | "years" | "unclear";
export type Confidence = "low" | "medium" | "high";

export const NEWS_TOPICS = [
  "earnings",
  "guidance",
  "deal",
  "contract",
  "product",
  "legal",
  "analyst",
  "insider",
  "offering",
  "management",
  "industry",
  "market",
  "other",
] as const;
export type NewsTopic = (typeof NEWS_TOPICS)[number];

export const TOPIC_LABEL: Record<NewsTopic, string> = {
  earnings: "Results",
  guidance: "Outlook",
  deal: "Deal",
  contract: "Contract",
  product: "Product",
  legal: "Legal",
  analyst: "Analyst view",
  insider: "Insider trade",
  offering: "Selling shares",
  management: "Management",
  industry: "Industry",
  market: "Whole market",
  other: "Other",
};

/** One insider's trade from a Form 4. */
export interface InsiderTrade {
  name: string;
  /** "Director", "CEO", "10% owner", ... */
  role: string;
  /** SEC transaction code: P open-market buy, S open-market sale, A award, F tax, M option exercise, G gift... */
  code: string;
  date: string;
  shares: number;
  /** Null when the form gives none (awards, gifts). */
  price: number | null;
  /** Shares owned after this trade. */
  ownedAfter: number | null;
  /** "A" acquired or "D" disposed. */
  acquired: boolean;
}

export interface FilingInfo {
  /** "8-K", "10-Q", "4", "S-3", ... */
  form: string;
  accession: string;
  /** 8-K item numbers, e.g. ["2.02", "9.01"]. */
  items?: string[];
  /** Form 4 lines that matter (buys and sells first). */
  insider?: InsiderTrade[];
}

/** The AI's reading of one item for one stock. */
export interface NewsImpact {
  symbol: string;
  leaning: Leaning;
  strength: Strength;
  horizon: Horizon;
  confidence: Confidence;
  /** Why it leans that way, in plain words. */
  reasoning: string;
  /** The best argument the other way. */
  counterCase: string;
}

export interface NewsAnalysis {
  model: string;
  analyzedAt: Date;
  /** Bumped when the prompt changes, so old readings can be redone. */
  promptVersion: number;
  /** Two or three plain sentences: what happened. */
  summary: string;
  /** Why someone holding the stock might care. */
  whyItMatters: string;
  topic: NewsTopic;
  /** False for roundups and passing mentions: less weight in the roll-up. */
  aboutTheCompany: boolean;
  impacts: NewsImpact[];
  /** Jargon from the article, explained. */
  terms: { term: string; meaning: string }[];
  /** Numbers the AI wrote that aren't in the article: shown as a warning. */
  unsupportedNumbers: string[];
}

export interface NewsItem {
  /** "benzinga:12345" or "sec:0001234567-24-000001". */
  _id: string;
  source: NewsSource;
  kind: NewsKind;
  /** Tickers the item is about (upper case). */
  symbols: string[];
  publishedAt: Date;
  headline: string;
  /** The source's own short summary, if any. */
  teaser?: string;
  /** Plain text of the article or filing, trimmed, for the AI. Not shown in full. */
  body?: string;
  url: string;
  author?: string;
  /** The outlet, for articles ("Benzinga", "PR Newswire" ...). */
  outlet?: string;
  filing?: FilingInfo;
  /** Plain-English line the app writes for filings and insider trades (no AI needed). */
  plain?: string;
  ai?: NewsAnalysis;
  /** Set when the AI couldn't read it; tried again later. */
  aiError?: string;
  fetchedAt: Date;
}

/** Leaning on a five-step scale, for the roll-up. */
export type RollupScore = -2 | -1 | 0 | 1 | 2;

export const SCORE_LABEL: Record<RollupScore, string> = {
  [-2]: "Leans clearly negative",
  [-1]: "Leans negative",
  0: "Mixed or neutral",
  1: "Leans positive",
  2: "Leans clearly positive",
};

/** The AI's read of all recent news for one ticker. */
export interface NewsRollup {
  _id: string; // symbol
  symbol: string;
  model: string;
  createdAt: Date;
  promptVersion: number;
  /** The newest item the roll-up includes, to tell when it's out of date. */
  newestItemAt: Date | null;
  itemCount: number;
  /** Days of news it covers. */
  days: number;
  score: RollupScore;
  confidence: Confidence;
  /** One sentence. */
  headline: string;
  summary: string;
  /** What someone buying now would be betting on. */
  bullCase: string[];
  /** What someone selling or staying away would worry about. */
  bearCase: string[];
  /** Things coming up that could move it. */
  watchFor: string[];
  /** What was in the news around politicians' trades, if any. */
  politicians: string | null;
  /** Every item given to the AI, in order: [N1] is itemIds[0]. */
  itemIds: string[];
  /** The items the text cites. */
  citedItemIds: string[];
  unsupportedNumbers: string[];
}

/** Bump when the per-item prompt changes. */
export const NEWS_PROMPT_VERSION = 2;
export const ROLLUP_PROMPT_VERSION = 2;

export interface RefreshNewsPayload {
  /** Defaults to everything the app follows (My stocks, holdings, ticker, alerts, awards). */
  symbols?: string[];
  /** On-demand look at one stock: also fetch news around politicians' trades and a longer stretch. */
  deep?: boolean;
  /** Read again items the AI already read (after a prompt change). */
  reanalyze?: boolean;
}

// ---------- Plain English for SEC filings ----------

/** What each 8-K item number means. https://www.sec.gov/answers/form8k.htm */
export const EIGHT_K_ITEMS: Record<string, string> = {
  "1.01": "signed an important agreement",
  "1.02": "ended an important agreement",
  "1.03": "bankruptcy or receivership",
  "1.04": "mine safety issue",
  "1.05": "cybersecurity incident",
  "2.01": "finished buying or selling a business or big asset",
  "2.02": "quarterly or yearly results",
  "2.03": "took on a big new debt",
  "2.04": "something sped up a debt payment",
  "2.05": "costs of cutting jobs or closing operations",
  "2.06": "wrote down the value of assets",
  "3.01": "stock exchange listing problem",
  "3.02": "sold shares privately",
  "3.03": "changed shareholders' rights",
  "4.01": "changed auditor",
  "4.02": "past financial reports can't be relied on",
  "5.01": "change in who controls the company",
  "5.02": "an executive or director joined, left or got a new pay deal",
  "5.03": "changed its bylaws or fiscal year",
  "5.04": "paused trading in the employee retirement plan",
  "5.05": "changed its code of ethics",
  "5.07": "results of a shareholder vote",
  "5.08": "shareholder director nominations",
  "7.01": "shared information with investors (often a presentation)",
  "8.01": "other news the company chose to report",
  "9.01": "attached financial statements or exhibits",
};

/** Items worth a careful read by the AI (others are routine). */
export const IMPORTANT_8K_ITEMS = new Set([
  "1.01",
  "1.02",
  "1.03",
  "1.05",
  "2.01",
  "2.02",
  "2.03",
  "2.04",
  "2.05",
  "2.06",
  "3.01",
  "3.02",
  "4.02",
  "5.01",
  "5.02",
  "7.01",
  "8.01",
]);

/** Plain names for the filing forms the app keeps. */
export function formLabel(form: string): string {
  const f = form.toUpperCase();
  if (f.startsWith("8-K")) return "Big-event report (8-K)";
  if (f.startsWith("6-K")) return "Report from a foreign company (6-K)";
  if (f.startsWith("10-Q")) return "Quarterly report (10-Q)";
  if (f.startsWith("10-K")) return "Yearly report (10-K)";
  if (f.startsWith("20-F") || f.startsWith("40-F")) return `Yearly report (${form})`;
  if (f === "4" || f === "4/A") return "Insider trade (Form 4)";
  if (f.startsWith("S-1") || f.startsWith("S-3") || f.startsWith("F-1") || f.startsWith("F-3"))
    return `Plan to sell shares (${form})`;
  if (f.startsWith("424B")) return `Share sale details (${form})`;
  if (/13D/.test(f)) return "Big holder, may seek influence (13D)";
  if (/13G/.test(f)) return "Big holder, passive (13G)";
  if (f.startsWith("144")) return "Planned insider sale (144)";
  return form;
}

/** Filing forms worth showing as news. Form 4 is handled separately. */
export function isNewsworthyForm(form: string): boolean {
  const f = form.toUpperCase();
  return (
    /^(8-K|6-K|10-Q|10-K|20-F|40-F|S-1|S-3|F-1|F-3|424B[1-5])(\/A)?$/.test(f) ||
    /^(SC |SCHEDULE )?13[DG](\/A)?$/.test(f) ||
    f === "144"
  );
}

/** Form 4 transaction codes, in plain words. */
export const INSIDER_CODE: Record<string, string> = {
  P: "bought on the open market",
  S: "sold on the open market",
  A: "was granted",
  M: "exercised options for",
  F: "handed back to cover taxes",
  G: "gave away",
  D: "sold back to the company",
  C: "converted",
  X: "exercised options for",
  J: "other change in",
};

const n0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const usd = (v: number) =>
  `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd0 = (v: number) => `$${n0.format(v)}`;

/** One line per insider trade, e.g. "Jane Doe (CEO) bought 10,000 shares at $2.10, about $21,000". */
export function describeInsiderTrade(t: InsiderTrade): string {
  const verb = INSIDER_CODE[t.code] ?? (t.acquired ? "acquired" : "disposed of");
  const shares = `${n0.format(t.shares)} shares`;
  const price =
    t.price != null && t.price > 0 ? ` at ${usd(t.price)}, about ${usd0(t.shares * t.price)}` : "";
  return `${t.name}${t.role ? ` (${t.role})` : ""} ${verb} ${shares}${price}`;
}

/** The app's own plain-English reading of a filing, used before (or instead of) the AI. */
export function describeFiling(f: FilingInfo): string {
  const form = f.form.toUpperCase();
  if (f.insider?.length) {
    const buys = f.insider.filter((t) => t.code === "P");
    const sells = f.insider.filter((t) => t.code === "S");
    const main = buys.length ? buys : sells.length ? sells : f.insider;
    let line = main.slice(0, 2).map(describeInsiderTrade).join("; ") + ".";
    if (buys.length)
      line +=
        " Insiders buying with their own money is often read as a sign they think the stock is cheap, though they can be wrong.";
    else if (sells.length)
      line +=
        " Insiders sell for many reasons (taxes, a house, spreading out their money), so one sale usually says little on its own.";
    else
      line +=
        " This isn't a purchase or sale on the market (it's pay, taxes, options or a gift), so it says little about what they think.";
    return line;
  }
  if (form.startsWith("8-K")) {
    const items = (f.items ?? []).filter((i) => i !== "9.01");
    const what = items.map((i) => EIGHT_K_ITEMS[i] ?? `item ${i}`);
    return what.length
      ? `The company told the SEC it ${joinAnd(what)}.`
      : "The company reported an event to the SEC.";
  }
  if (form.startsWith("10-Q"))
    return "The company's quarterly report: results and risks, in detail.";
  if (form.startsWith("10-K"))
    return "The company's yearly report: the full picture of its business, results and risks.";
  if (/^(S-1|S-3|F-1|F-3)/.test(form))
    return "The company registered shares it may sell. New shares can raise cash but split the company into more pieces (dilution), which often weighs on the price.";
  if (form.startsWith("424B"))
    return "Details of a share or debt sale. Selling new shares raises cash but usually dilutes existing owners.";
  if (/13D/.test(form))
    return "Someone now owns over 5% of the company and may try to influence how it's run.";
  if (/13G/.test(form))
    return "A big, passive investor (often a fund) owns over 5% of the company.";
  if (form.startsWith("144"))
    return "An insider told the SEC they plan to sell shares. The sale itself shows up later on a Form 4.";
  return "A filing with the SEC.";
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

// ---------- Market reaction ----------

export interface NewsReaction {
  /** The first trading day the news could move the price. */
  day: string;
  /** Close that day vs the close before. */
  oneDay: number;
  /** Five trading days later vs the close before; null if not that far yet. */
  fiveDay: number | null;
}

const nyParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** New York date and minutes after midnight. */
export function nyDateTime(d: Date): { date: string; minutes: number } {
  const p = Object.fromEntries(nyParts.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/**
 * How the stock moved when the news came out. News after the 4pm close
 * counts toward the next trading day. Uses adjusted closes.
 */
export function newsReaction(
  publishedAt: Date,
  dates: readonly string[],
  closes: readonly number[],
): NewsReaction | null {
  const { date, minutes } = nyDateTime(publishedAt);
  const afterClose = minutes >= 16 * 60;
  // First trading day on/after the date (strictly after when published after the close).
  let lo = 0;
  let hi = dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (afterClose ? dates[mid]! <= date : dates[mid]! < date) lo = mid + 1;
    else hi = mid;
  }
  const i = lo;
  if (i <= 0 || i >= dates.length) return null;
  const before = closes[i - 1]!;
  if (!(before > 0)) return null;
  return {
    day: dates[i]!,
    oneDay: closes[i]! / before - 1,
    fiveDay: i + 4 < closes.length ? closes[i + 4]! / before - 1 : null,
  };
}

// ---------- Text helpers ----------

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  bull: "•",
};

/** HTML to readable plain text (good enough for articles and SEC filings). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<ix:header[\s\S]*?<\/ix:header>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Labels for the UI. */
export const LEANING_LABEL: Record<Leaning, string> = {
  positive: "Good news for the stock",
  negative: "Bad news for the stock",
  mixed: "Mixed",
  neutral: "Probably doesn't matter much",
};

export const HORIZON_LABEL: Record<Horizon, string> = {
  days: "days to weeks",
  months: "months",
  years: "years",
  unclear: "unclear",
};
