import {
  EIGHT_K_ITEMS,
  describeFiling,
  htmlToText,
  isNewsworthyForm,
  type FilingInfo,
  type InsiderTrade,
  type NewsItem,
} from "@strategy-lab/shared";

/**
 * Free news sources:
 * - Alpaca news (Benzinga and partners), same keys as prices.
 *   https://docs.alpaca.markets/us/reference/news-3
 * - Finnhub company news, optional free key.
 *   https://finnhub.io/docs/api/company-news
 * - SEC EDGAR filings. The SEC asks every program to name itself with a contact
 *   email and stay under 10 requests a second.
 *   https://www.sec.gov/os/accessing-edgar-data
 */

type FetchLike = typeof fetch;
export type FetchedItem = Omit<NewsItem, "fetchedAt" | "ai" | "aiError">;

/** Article bodies the AI reads are cut to this many characters. */
export const MAX_BODY = 6000;

const trimBody = (s: string | undefined) => {
  const t = s ? htmlToText(s) : "";
  return t ? t.slice(0, MAX_BODY) : undefined;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Alpaca ----------

interface AlpacaNewsArticle {
  id: number;
  headline: string;
  author?: string;
  created_at: string;
  updated_at?: string;
  summary?: string;
  content?: string;
  url?: string;
  symbols?: string[];
  source?: string;
}

const OUTLET: Record<string, string> = {
  benzinga: "Benzinga",
  "fiscal.ai": "Company press release (summarized by Fiscal.ai)",
};

export function fromAlpacaArticle(a: AlpacaNewsArticle): FetchedItem {
  const body = trimBody(a.content) ?? trimBody(a.summary);
  const teaser = a.summary ? htmlToText(a.summary).slice(0, 600) : undefined;
  return {
    _id: `alpaca:${a.id}`,
    source: "benzinga",
    kind: "article",
    symbols: [...new Set((a.symbols ?? []).map((s) => s.toUpperCase()))],
    publishedAt: new Date(a.created_at),
    headline: htmlToText(a.headline).slice(0, 400),
    ...(teaser ? { teaser } : {}),
    ...(body ? { body } : {}),
    url: a.url || `https://www.benzinga.com/search?q=${encodeURIComponent(a.headline)}`,
    ...(a.author ? { author: a.author } : {}),
    outlet: a.source ? (OUTLET[a.source] ?? a.source) : "Benzinga",
  };
}

export class AlpacaNews {
  constructor(
    private readonly keys: { keyId: string; secretKey: string },
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  /** News tagged with any of these tickers between two dates, newest first. */
  async news(
    symbols: readonly string[],
    start: string,
    end?: string,
    maxItems = 200,
  ): Promise<FetchedItem[]> {
    const out: FetchedItem[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        symbols: symbols.join(","),
        start,
        limit: "50",
        sort: "desc",
        include_content: "true",
        ...(end ? { end } : {}),
        ...(pageToken ? { page_token: pageToken } : {}),
      });
      let res: Response;
      for (let attempt = 0; ; attempt++) {
        res = await this.fetchImpl(`https://data.alpaca.markets/v1beta1/news?${params}`, {
          headers: {
            "APCA-API-KEY-ID": this.keys.keyId,
            "APCA-API-SECRET-KEY": this.keys.secretKey,
            accept: "application/json",
          },
        });
        if (res.status === 429 && attempt < 4) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        break;
      }
      if (res.status === 401 || res.status === 403)
        throw new Error("Alpaca refused the news request. Check the Alpaca keys in .env.local.");
      if (!res.ok)
        throw new Error(
          `Alpaca news failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`,
        );
      const body = (await res.json()) as {
        news: AlpacaNewsArticle[];
        next_page_token: string | null;
      };
      out.push(...body.news.map(fromAlpacaArticle));
      pageToken = body.next_page_token ?? undefined;
    } while (pageToken && out.length < maxItems);
    return out;
  }
}

// ---------- Finnhub (optional) ----------

interface FinnhubArticle {
  id: number;
  datetime: number;
  headline: string;
  summary?: string;
  source?: string;
  url: string;
  related?: string;
  category?: string;
}

export function fromFinnhubArticle(a: FinnhubArticle, symbol: string): FetchedItem {
  const teaser = a.summary ? htmlToText(a.summary).slice(0, 600) : undefined;
  return {
    _id: `finnhub:${a.id}`,
    source: "benzinga",
    kind: "article",
    symbols: [
      ...new Set(
        [symbol, ...(a.related ?? "").split(",")]
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      ),
    ],
    publishedAt: new Date(a.datetime * 1000),
    headline: htmlToText(a.headline).slice(0, 400),
    ...(teaser ? { teaser, body: teaser } : {}),
    url: a.url,
    outlet: a.source || "Finnhub",
  };
}

export class FinnhubNews {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  /** Free plan: about a year back, 60 calls a minute. */
  async news(symbol: string, from: string, to: string): Promise<FetchedItem[]> {
    const params = new URLSearchParams({ symbol, from, to, token: this.token });
    const res = await this.fetchImpl(`https://finnhub.io/api/v1/company-news?${params}`);
    if (res.status === 429) {
      await sleep(5000);
      return [];
    }
    if (res.status === 401 || res.status === 403)
      throw new Error("Finnhub refused the key. Check FINNHUB_API_KEY in .env.local.");
    if (!res.ok) throw new Error(`Finnhub news failed: HTTP ${res.status}`);
    const list = (await res.json()) as FinnhubArticle[];
    await sleep(1100); // stay under 60 a minute
    return list.slice(0, 150).map((a) => fromFinnhubArticle(a, symbol));
  }
}

// ---------- SEC EDGAR ----------

export interface SecCompany {
  cik: number;
  ticker: string;
  title: string;
}

interface Submissions {
  cik: string;
  name: string;
  filings: {
    recent: {
      accessionNumber: string[];
      filingDate: string[];
      acceptanceDateTime: string[];
      form: string[];
      items: string[];
      primaryDocument: string[];
      primaryDocDescription?: string[];
    };
  };
}

export interface SecFiling {
  accession: string;
  form: string;
  filingDate: string;
  acceptedAt: Date;
  items: string[];
  primaryDocument: string;
  description?: string;
}

const pad10 = (cik: number) => String(cik).padStart(10, "0");
export const archiveUrl = (cik: number, accession: string, file = "") =>
  `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}/${file}`;

/** The SEC's list of filings, newest first, kept to what's worth showing. */
export function recentFilings(sub: Submissions, since: string): SecFiling[] {
  const r = sub.filings.recent;
  const out: SecFiling[] = [];
  for (let i = 0; i < r.accessionNumber.length; i++) {
    const form = r.form[i]!;
    if (r.filingDate[i]! < since) continue;
    if (form !== "4" && form !== "4/A" && !isNewsworthyForm(form)) continue;
    out.push({
      accession: r.accessionNumber[i]!,
      form,
      filingDate: r.filingDate[i]!,
      acceptedAt: new Date(r.acceptanceDateTime[i] || `${r.filingDate[i]}T12:00:00Z`),
      items: (r.items[i] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      primaryDocument: r.primaryDocument[i]!,
      ...(r.primaryDocDescription?.[i] ? { description: r.primaryDocDescription[i] } : {}),
    });
  }
  return out;
}

// Form 4 XML is small and regular; a few regexes read what we need.
const tag = (xml: string, name: string): string | undefined => {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i").exec(xml);
  if (!m) return undefined;
  const inner = /<value>([\s\S]*?)<\/value>/i.exec(m[1]!)?.[1] ?? m[1]!.replace(/<[^>]*>/g, "");
  const text = htmlToText(inner).trim();
  return text || undefined;
};
const flag = (xml: string, name: string) => /^(1|true)$/i.test(tag(xml, name) ?? "");

/** "Executive Vice President" etc. Titles written as "See remarks" are read from the remarks. */
function insiderRole(owner: string, remarks: string | undefined): string {
  const roles: string[] = [];
  let title = tag(owner, "officerTitle");
  if (title && /see remarks/i.test(title)) {
    const m = remarks && /is (?:the |an? )?([^.]{3,80}?) of the (?:Issuer|Company)/i.exec(remarks);
    title = m?.[1] ?? "Officer";
  }
  if (flag(owner, "isOfficer")) roles.push(title || "Officer");
  if (flag(owner, "isDirector")) roles.push("Director");
  if (flag(owner, "isTenPercentOwner")) roles.push("10% owner");
  if (!roles.length && flag(owner, "isOther")) roles.push(tag(owner, "otherText") || "Insider");
  return roles.join(", ");
}

/** "SMITH JOHN A" or "Young James" → "John A Smith", "James Young" (Form 4 lists last name first). */
export function tidyName(raw: string): string {
  const shout = raw === raw.toUpperCase();
  const cap = (w: string) => (shout && w.length > 1 ? w.charAt(0) + w.slice(1).toLowerCase() : w);
  const words = raw.replace(/,/g, " ").split(/\s+/).filter(Boolean).map(cap);
  if (
    /\b(LLC|LP|INC|CORP|FUND|TRUST|L\.P\.|PARTNERS|CAPITAL|HOLDINGS|MANAGEMENT|GROUP)\b/i.test(raw)
  )
    return words.join(" ");
  if (words.length < 2) return words.join(" ");
  return [...words.slice(1), words[0]!].join(" ");
}

/** The open-market and other stock (not option) lines from a Form 4. */
export function parseForm4(xml: string): InsiderTrade[] {
  const owners = [...xml.matchAll(/<reportingOwner>([\s\S]*?)<\/reportingOwner>/gi)].map(
    (m) => m[1]!,
  );
  const first = owners[0] ?? "";
  const name = tidyName(tag(first, "rptOwnerName") ?? "Unknown");
  const role = insiderRole(first, tag(xml, "remarks"));
  const out: InsiderTrade[] = [];
  for (const m of xml.matchAll(
    /<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/gi,
  )) {
    const t = m[1]!;
    const shares = Number(tag(t, "transactionShares"));
    if (!Number.isFinite(shares) || shares <= 0) continue;
    const price = Number(tag(t, "transactionPricePerShare"));
    const after = Number(tag(t, "sharesOwnedFollowingTransaction"));
    out.push({
      name,
      role,
      code: (tag(t, "transactionCode") ?? "J").toUpperCase(),
      date: (tag(t, "transactionDate") ?? "").slice(0, 10),
      shares,
      price: Number.isFinite(price) && price > 0 ? price : null,
      ownedAfter: Number.isFinite(after) ? after : null,
      acquired: (tag(t, "transactionAcquiredDisposedCode") ?? "A").toUpperCase() === "A",
    });
  }
  // Buys and sells first, they're what people look for.
  const rank = (c: string) => (c === "P" ? 0 : c === "S" ? 1 : 2);
  return out.sort((a, b) => rank(a.code) - rank(b.code));
}

export class SecClient {
  private last = 0;
  constructor(
    private readonly userAgent: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private async get(url: string): Promise<Response> {
    // About 6 a second, well under the SEC's limit of 10.
    const wait = this.last + 160 - Date.now();
    if (wait > 0) await sleep(wait);
    this.last = Date.now();
    const res = await this.fetchImpl(url, {
      headers: { "User-Agent": this.userAgent, "Accept-Encoding": "gzip, deflate" },
    });
    if (res.status === 403)
      throw new Error(
        "The SEC refused the request. It needs a contact email: set SEC_CONTACT_EMAIL in .env.local.",
      );
    return res;
  }

  /** Every listed company's ticker and CIK (the SEC's id), about 10,000 rows. */
  async companies(): Promise<SecCompany[]> {
    const res = await this.get("https://www.sec.gov/files/company_tickers.json");
    if (!res.ok) throw new Error(`SEC ticker list failed: HTTP ${res.status}`);
    const body = (await res.json()) as Record<
      string,
      { cik_str: number; ticker: string; title: string }
    >;
    return Object.values(body).map((c) => ({
      cik: c.cik_str,
      ticker: c.ticker.toUpperCase(),
      title: c.title,
    }));
  }

  async submissions(cik: number): Promise<Submissions | null> {
    const res = await this.get(`https://data.sec.gov/submissions/CIK${pad10(cik)}.json`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`SEC filings list failed: HTTP ${res.status}`);
    return (await res.json()) as Submissions;
  }

  async text(url: string): Promise<string | null> {
    const res = await this.get(url);
    if (!res.ok) return null;
    return res.text();
  }
}

/** Turns one SEC filing into a news item, reading Form 4s and 8-Ks. */
export async function filingToItem(
  sec: SecClient,
  company: SecCompany,
  f: SecFiling,
  readDocs: boolean,
): Promise<FetchedItem | null> {
  const isForm4 = f.form === "4" || f.form === "4/A";
  const url = archiveUrl(company.cik, f.accession, f.primaryDocument);
  const filing: FilingInfo = {
    form: f.form,
    accession: f.accession,
    ...(f.items.length ? { items: f.items } : {}),
  };
  let body: string | undefined;
  if (isForm4) {
    // The primary document is the XML run through a stylesheet; the raw XML has the same name.
    const xml = await sec.text(
      archiveUrl(company.cik, f.accession, f.primaryDocument.split("/").at(-1)!),
    );
    if (!xml) return null;
    const trades = parseForm4(xml);
    if (!trades.length) return null;
    filing.insider = trades.slice(0, 8);
  } else if (readDocs && /^(8-K|6-K)/i.test(f.form)) {
    const html = await sec.text(url);
    if (html) body = htmlToText(html).slice(0, 6000);
  }
  const plain = describeFiling(filing);
  const insider = filing.insider?.[0];
  const headline = insider
    ? `${insider.name}${insider.role ? `, ${insider.role},` : ""} ${
        filing.insider!.some((t) => t.code === "P")
          ? "bought shares"
          : filing.insider!.some((t) => t.code === "S")
            ? "sold shares"
            : "reported a change in shares"
      }`
    : filingHeadline(company.title, f);
  return {
    _id: `sec:${f.accession}`,
    source: "sec",
    kind: isForm4 ? "insider" : "filing",
    symbols: [company.ticker],
    publishedAt: f.acceptedAt,
    headline: headline.slice(0, 300),
    teaser: plain,
    ...(body ? { body } : {}),
    url,
    outlet: "SEC EDGAR",
    filing,
    plain,
  };
}

const FORM_SHORT: [RegExp, string][] = [
  [/^8-K/i, "reported"],
  [/^6-K/i, "filed a report"],
  [/^10-Q/i, "filed its quarterly report"],
  [/^10-K/i, "filed its yearly report"],
  [/^(20|40)-F/i, "filed its yearly report"],
  [/^(S-1|S-3|F-1|F-3)/i, "registered shares it may sell"],
  [/^424B/i, "filed details of a share or debt sale"],
  [/13D/i, "has a new big holder seeking influence"],
  [/13G/i, "has a big passive holder"],
  [/^144/i, "insider gave notice of a planned sale"],
];

/** "Smart Sand: reported quarterly or yearly results" */
export function filingHeadline(company: string, f: Pick<SecFiling, "form" | "items">): string {
  const verb = FORM_SHORT.find(([re]) => re.test(f.form))?.[1] ?? `filed a ${f.form}`;
  const name = company.replace(/,?\s+(Inc|Corp|Corporation|Co|Ltd|plc|N\.V|S\.A)\.?$/i, "");
  if (/^8-K/i.test(f.form)) {
    const items = f.items.filter((i) => i !== "9.01");
    const what = items.map((i) => EIGHT_K_ITEMS[i]).filter(Boolean);
    return `${name}: ${what.length ? what.slice(0, 2).join("; ") : "reported an event"}${f.form.endsWith("/A") ? " (correction)" : ""}`;
  }
  return `${name} ${verb}`;
}
