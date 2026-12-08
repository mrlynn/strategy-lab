/**
 * Senate trade reports, from the Senate's public eFD site (efdsearch.senate.gov).
 *
 * The site asks every visitor to accept its terms before searching: reports may
 * not be used for commercial purposes, credit ratings or fundraising. The owner
 * agreed (2026-12-08) that the app may accept them for personal use.
 *
 * Search results come back as JSON; each online-filed report is an HTML page
 * with a transactions table. Paper reports are scanned images and aren't read.
 */
import { ASSET_CODES, clean, ownerFrom, parseAmount, slug, tradeTypeFrom, usDate } from "./common";
import type { ParsedTrade } from "./types";

export const SENATE_BASE = "https://efdsearch.senate.gov";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";

export interface SenateReportRow {
  reportId: string;
  name: string;
  first: string;
  last: string;
  filedDate: string;
  format: "electronic" | "paper";
  memberKey: string;
  url: string;
  amendment: boolean;
}

export function senateMemberKey(last: string, first: string): string {
  return `senate-${slug(last)}-${slug(first.split(" ")[0] ?? first)}`;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
const text = (html: string) => clean(decode(html.replace(/<[^>]+>/g, " ")));

/** Rows from the search endpoint's JSON ({ data: [[first, last, display, link, date], ...] }). */
export function parseSenateSearch(json: unknown): { rows: SenateReportRow[]; total: number } {
  const j = json as { data?: unknown[][]; recordsTotal?: number };
  const rows: SenateReportRow[] = [];
  for (const r of j.data ?? []) {
    const [first, last, display, link, date] = r.map((x) => String(x ?? ""));
    const href = /href="([^"]+)"/.exec(decode(link!))?.[1];
    const filedDate = usDate(date!);
    if (!href || !filedDate) continue;
    const format = href.includes("/view/ptr/") ? "electronic" : "paper";
    const reportId = href.replace(/\/$/, "").split("/").at(-1)!;
    // "Tuberville, Tommy (Senator)" -> "Tommy Tuberville"
    const disp = clean(display!.replace(/\(.*?\)/g, ""));
    const [dLast, dFirst] = disp.split(",").map((s) => s.trim());
    const name = dFirst ? `${dFirst} ${dLast}` : clean(`${first} ${last}`);
    rows.push({
      reportId,
      name,
      first: clean(first!),
      last: clean(last!),
      filedDate,
      format,
      memberKey: senateMemberKey(clean(last!), clean(first!)),
      url: new URL(href, SENATE_BASE).toString(),
      amendment: /amendment/i.test(text(link!)),
    });
  }
  return { rows, total: Number(j.recordsTotal ?? rows.length) };
}

const SENATE_TYPES: Record<string, string> = {
  stock: "ST",
  "stock option": "OP",
  "corporate bond": "CS",
  "municipal security": "GS",
  "mutual fund": "MF",
  "exchange traded fund": "EF",
  "non-public stock": "PS",
  cryptocurrency: "CT",
  other: "OT",
};

/** The transactions table of one online-filed Senate report. */
export function parseSenatePtr(html: string): ParsedTrade[] {
  const tbody = /<tbody>([\s\S]*?)<\/tbody>/.exec(html)?.[1] ?? "";
  const out: ParsedTrade[] = [];
  for (const row of tbody.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]!);
    if (cells.length < 8) continue;
    const [, dateC, ownerC, tickerC, assetC, typeC, kindC, amountC, commentC] = cells;
    const tradeDate = usDate(text(dateC!));
    if (!tradeDate) continue;
    // The asset cell holds the name, then optional "Company:"/"Description:" lines.
    const assetMain = text(assetC!.split(/<div/)[0]!);
    let ticker = text(tickerC!).replace(/^--$/, "");
    let assetName = assetMain;
    // Some filers put the ticker in the name instead: "AAPL - Apple Inc. - Common Stock".
    const lead = /^([A-Z][A-Z.]{0,5}) - (.+)$/.exec(assetMain);
    if (!ticker && lead) {
      ticker = lead[1]!;
      assetName = lead[2]!;
    }
    const typeText = text(typeC!);
    const code = SENATE_TYPES[typeText.toLowerCase()];
    const amountText = text(amountC!);
    const amount = parseAmount(amountText);
    const comment = text(commentC ?? "").replace(/^--$/, "");
    const symbol = ticker ? ticker.toUpperCase().replace("/", ".") : undefined;
    out.push({
      assetName,
      ...(symbol ? { symbol } : {}),
      ...(code ? { assetCode: code } : {}),
      assetType: code ? (ASSET_CODES[code] ?? typeText) : typeText,
      // Senate reports don't separate funds from stocks; both come as "Stock".
      copyable: !!symbol && code === "ST",
      type: tradeTypeFrom(text(kindC!)),
      owner: ownerFrom(text(ownerC!)),
      tradeDate,
      amountMin: amount?.min ?? 0,
      amountMax: amount ? amount.max : null,
      amountText: amountText || "Not given",
      ...(comment ? { comment: comment.slice(0, 500) } : {}),
    });
  }
  return out;
}

/** A tiny cookie-keeping client for the eFD site. */
export class SenateClient {
  private cookies = new Map<string, string>();
  private agreed = false;
  constructor(private readonly fetchFn: typeof fetch = fetch) {}

  private cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const res = await this.fetchFn(url, {
      ...init,
      redirect: "manual",
      headers: {
        "User-Agent": UA,
        Cookie: this.cookieHeader(),
        ...(init.headers as Record<string, string>),
      },
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const eq = pair!.indexOf("=");
      if (eq > 0) this.cookies.set(pair!.slice(0, eq).trim(), pair!.slice(eq + 1).trim());
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location"))
      return this.request(new URL(res.headers.get("location")!, url).toString());
    return res;
  }

  /** Accepts the site's terms (personal use) so searches and reports open. */
  async agree(): Promise<void> {
    const home = `${SENATE_BASE}/search/home/`;
    const page = await (await this.request(home)).text();
    const token = /name="csrfmiddlewaretoken" value="([^"]+)"/.exec(page)?.[1];
    if (!token) throw new Error("The Senate site's start page changed; couldn't find its form.");
    const res = await this.request(home, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: home },
      body: new URLSearchParams({ prohibition_agreement: "1", csrfmiddlewaretoken: token }),
    });
    if (!res.ok) throw new Error(`The Senate site refused the terms step (HTTP ${res.status}).`);
    await res.arrayBuffer();
    this.agreed = true;
  }

  async search(fromDate: string, start: number, length = 100) {
    if (!this.agreed) await this.agree();
    const [y, m, d] = fromDate.split("-");
    const res = await this.request(`${SENATE_BASE}/search/report/data/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-CSRFToken": this.cookies.get("csrftoken") ?? "",
        Referer: `${SENATE_BASE}/search/`,
      },
      body: new URLSearchParams({
        start: String(start),
        length: String(length),
        report_types: "[11]",
        filer_types: "[]",
        submitted_start_date: `${m}/${d}/${y} 00:00:00`,
        submitted_end_date: "",
        candidate_state: "",
        senator_state: "",
        office_id: "",
        first_name: "",
        last_name: "",
      }),
    });
    if (!res.ok) throw new Error(`Senate search failed (HTTP ${res.status}).`);
    return parseSenateSearch(await res.json());
  }

  async report(url: string): Promise<string> {
    if (!this.agreed) await this.agree();
    const res = await this.request(url, { headers: { Referer: `${SENATE_BASE}/search/` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    if (html.includes('name="prohibition_agreement"')) {
      // The session expired; agree again once.
      this.agreed = false;
      await this.agree();
      return (await this.request(url)).text();
    }
    return html;
  }
}
