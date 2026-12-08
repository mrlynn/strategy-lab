/**
 * House of Representatives trade reports, from the Clerk's public site:
 *
 * - A yearly index: https://disclosures-clerk.house.gov/public_disc/financial-pdfs/{YEAR}FD.zip
 *   holds a tab-separated list of every disclosure filed that year. FilingType "P"
 *   is a periodic transaction report (a trade report).
 * - Each report is a PDF at /public_disc/ptr-pdfs/{YEAR}/{DocID}.pdf. Reports filed
 *   online (8-digit ids starting with 2) have real text, laid out in columns, which
 *   we read by position. Paper reports are scanned images we can't read; they are
 *   listed with a link instead.
 */
import {
  ASSET_CODES,
  COPYABLE_CODES,
  clean,
  daysBetween,
  ownerFrom,
  parseAmount,
  slug,
  tickerFrom,
  tradeTypeFrom,
  usDate,
} from "./common";
import type { ParsedTrade } from "./types";

export const HOUSE_BASE = "https://disclosures-clerk.house.gov/public_disc";

export interface HouseIndexRow {
  docId: string;
  year: number;
  name: string;
  last: string;
  first: string;
  /** e.g. "CA11". */
  stateDst: string;
  filedDate: string;
  format: "electronic" | "paper";
  memberKey: string;
  url: string;
}

export function houseMemberKey(stateDst: string, last: string, first: string): string {
  return `house-${slug(stateDst.slice(0, 2))}-${slug(last)}-${slug(first)}`;
}

/** Trade reports (FilingType P) from a yearly index file. */
export function parseHouseIndex(text: string): HouseIndexRow[] {
  const lines = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).split(/\r?\n/);
  const header = lines[0]?.split("\t").map((h) => h.trim()) ?? [];
  const col = (n: string) => header.indexOf(n);
  const [iPrefix, iLast, iFirst, iSuffix, iType, iState, iYear, iDate, iDoc] = [
    "Prefix",
    "Last",
    "First",
    "Suffix",
    "FilingType",
    "StateDst",
    "Year",
    "FilingDate",
    "DocID",
  ].map(col);
  if ([iLast, iFirst, iType, iDate, iDoc].some((i) => i! < 0))
    throw new Error("The House index file has an unexpected layout.");
  const out: HouseIndexRow[] = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const c = line.split("\t");
    if (c[iType!]?.trim() !== "P") continue;
    const docId = c[iDoc!]!.trim();
    const filedDate = usDate(c[iDate!] ?? "");
    const year = Number(c[iYear!]) || Number(filedDate?.slice(0, 4));
    if (!docId || !filedDate) continue;
    const last = clean(c[iLast!] ?? "");
    const first = clean(c[iFirst!] ?? "");
    const suffix = clean(c[iSuffix!] ?? "");
    const prefix = clean(c[iPrefix!] ?? "");
    const stateDst = clean(c[iState!] ?? "");
    void prefix;
    out.push({
      docId,
      year,
      name: [first, last, suffix].filter(Boolean).join(" "),
      last,
      first,
      stateDst,
      filedDate,
      format: /^2\d{7}$/.test(docId) ? "electronic" : "paper",
      memberKey: houseMemberKey(stateDst, last, first),
      url: `${HOUSE_BASE}/ptr-pdfs/${year}/${docId}.pdf`,
    });
  }
  return out;
}

export interface PdfItem {
  page: number;
  x: number;
  y: number;
  str: string;
}

/** Positioned text from a PDF, using pdf.js. */
export async function pdfItems(data: Uint8Array): Promise<PdfItem[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data, verbosity: 0 });
  const doc = await task.promise;
  const items: PdfItem[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      for (const it of tc.items) {
        if (!("str" in it)) continue;
        const str = clean(it.str);
        if (str) items.push({ page: p, x: it.transform[4], y: it.transform[5], str });
      }
    }
  } finally {
    await task.destroy();
  }
  return items;
}

/** Lines under a trade: filing status, sub-owner, location, description, comment. */
const LABEL_RE = /^(F S|S O|L|D|C) ?:/;
const TYPE_RE = /^(P|S|S \(partial\)|E)$/;
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

interface Columns {
  owner: number;
  asset: number;
  type: number;
  date: number;
  notified: number;
  amount: number;
  cap: number;
}

function columnsOn(items: PdfItem[]): { cols: Columns; headerY: number } | null {
  const owner = items.find((i) => i.str === "Owner");
  const asset = items.find((i) => i.str === "Asset" && owner && near(i.y, owner.y, 2));
  if (!owner || !asset) return null;
  const row = items.filter((i) => near(i.y, owner.y, 2));
  const at = (s: string) => row.find((i) => i.str === s)?.x;
  const type = at("Transaction");
  const notified = at("Notification");
  const date = row.find((i) => i.str === "Date" && type != null && i.x > type)?.x;
  const amount = at("Amount");
  const cap = at("Cap.") ?? 525;
  if (type == null || date == null || notified == null || amount == null) return null;
  // "$200?" sits two lines under the header row.
  return {
    cols: { owner: owner.x, asset: asset.x, type, date, notified, amount, cap },
    headerY: owner.y - 30,
  };
}

/** The trade lines of one online-filed House report. */
export function parseHousePtr(items: PdfItem[]): ParsedTrade[] {
  const pages = [...new Set(items.map((i) => i.page))].sort((a, b) => a - b);
  let cols: Columns | null = null;
  const rows: {
    owner?: string;
    asset: string[];
    type: string;
    tradeDate: string;
    amount: string[];
    desc: string[];
  }[] = [];
  let ended = false;
  for (const p of pages) {
    if (ended) break;
    const onPage = items.filter((i) => i.page === p);
    const found = columnsOn(onPage);
    if (found) cols = found.cols;
    if (!cols) continue;
    const c = cols;
    const top = found ? found.headerY : Infinity;
    const footer = onPage.find((i) => i.str.startsWith("* For the complete list of asset type"));
    const bottom = footer ? footer.y : -Infinity;
    if (footer) ended = true;
    const body = onPage
      .filter((i) => i.y < top && i.y > bottom && !i.str.startsWith("Filing ID #"))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const anchors = body.filter(
      (i) =>
        near(i.x, c.type, 8) &&
        TYPE_RE.test(i.str) &&
        body.some((d) => near(d.x, c.date, 8) && near(d.y, i.y, 2) && usDate(d.str)),
    );
    // Lines above the first anchor on a page continue the previous row.
    const firstY = anchors[0]?.y ?? -Infinity;
    const prev = rows.at(-1);
    if (prev)
      for (const i of body) {
        if (i.y <= firstY + 4) continue;
        const assetOpen = !prev.asset.some((a) => /\[[A-Z]{2}\]/.test(a));
        if (near(i.x, c.asset, 12)) {
          if (assetOpen && !LABEL_RE.test(i.str)) prev.asset.push(i.str);
          else prev.desc.push(i.str);
        } else if (near(i.x, c.amount, 10) && /-$/.test(prev.amount.join(" ").trim()))
          prev.amount.push(i.str);
      }
    anchors.forEach((a, k) => {
      const nextY = anchors[k + 1]?.y ?? -Infinity;
      const inRow = body.filter((i) => i.y <= a.y + 4 && i.y > nextY + 4);
      const assetCol = inRow.filter((i) => near(i.x, c.asset, 12));
      const asset: string[] = [];
      const desc: string[] = [];
      let inAsset = true;
      for (const i of assetCol) {
        if (LABEL_RE.test(i.str)) inAsset = false;
        if (inAsset) {
          asset.push(i.str);
          if (/\[[A-Z]{2}\]/.test(i.str)) inAsset = false;
        } else desc.push(i.str);
      }
      const ownerItem = inRow.find((i) => near(i.x, c.owner, 10) && near(i.y, a.y, 2));
      const dateItem = inRow.find((i) => near(i.x, c.date, 8) && near(i.y, a.y, 2))!;
      const amount = inRow
        .filter((i) => near(i.x, c.amount, 10) && i.y <= a.y + 2 && i.y >= a.y - 14)
        .map((i) => i.str);
      rows.push({
        ...(ownerItem ? { owner: ownerItem.str } : {}),
        asset,
        type: a.str,
        tradeDate: usDate(dateItem.str)!,
        amount,
        desc,
      });
    });
  }
  return rows.map((r) => {
    const assetText = clean(r.asset.join(" "));
    const code = /\[([A-Z]{2})\]/.exec(assetText)?.[1];
    const assetName = clean(assetText.replace(/\[[A-Z]{2}\]/, ""));
    const amountText = clean(r.amount.join(" "));
    const amount = parseAmount(amountText);
    const symbol = tickerFrom(assetName);
    const description = r.desc
      .filter((d) => !/^(F S|S O|L)\s?:/.test(d))
      .join(" ")
      .replace(/^D\s?:\s*/, "");
    return {
      assetName,
      ...(symbol ? { symbol } : {}),
      ...(code ? { assetCode: code, assetType: ASSET_CODES[code] ?? code } : {}),
      // Some filers list funds as "Other"; a ticker plus "ETF" in the name is enough.
      copyable:
        !!symbol &&
        !!code &&
        (COPYABLE_CODES.has(code) || (code === "OT" && /\bETF\b/i.test(assetName))),
      type: tradeTypeFrom(r.type),
      owner: ownerFrom(r.owner),
      tradeDate: r.tradeDate,
      amountMin: amount?.min ?? 0,
      amountMax: amount ? amount.max : null,
      amountText: amountText || "Not given",
      ...(description ? { comment: clean(description).slice(0, 500) } : {}),
    };
  });
}

/** Days late, clamped at zero (a few reports list a later trade date by mistake). */
export const lateBy = (tradeDate: string, filed: string) =>
  Math.max(0, daysBetween(tradeDate, filed));
