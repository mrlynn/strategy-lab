import type { PoliticianTradeType, TradeOwner } from "@strategy-lab/shared";

/** Asset type codes used on House and Senate reports, in plain words. */
export const ASSET_CODES: Record<string, string> = {
  ST: "Stock",
  EF: "Exchange-traded fund",
  ET: "Exchange-traded note",
  MF: "Mutual fund",
  OP: "Stock option",
  CS: "Corporate bond",
  GS: "Government bond",
  AB: "Asset-backed security",
  CT: "Cryptocurrency",
  OT: "Other",
  PS: "Private stock",
  HE: "Hedge or private equity fund",
  RE: "Real estate",
  OI: "Ownership interest",
};

/** Only stocks and funds that trade on an exchange can be copied with play money. */
export const COPYABLE_CODES = new Set(["ST", "EF", "ET"]);

export function clean(s: string): string {
  // pdf.js pads some letter-spaced headings with NUL characters.
  return s.split(String.fromCharCode(0)).join("").replace(/\s+/g, " ").trim();
}

/** "01/16/2026" -> "2026-01-16". Returns null for anything else. */
export function usDate(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  return `${m[3]}-${m[1]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** "$1,001 - $15,000" / "Over $50,000,000" -> numbers. */
export function parseAmount(text: string): { min: number; max: number | null } | null {
  const t = clean(text);
  const nums = [...t.matchAll(/\$\s?([\d,]+)/g)].map((m) => Number(m[1]!.replace(/,/g, "")));
  if (!nums.length) return null;
  if (/over/i.test(t) || nums.length === 1) return { min: nums[0]!, max: null };
  return { min: nums[0]!, max: nums[1]! };
}

export function ownerFrom(code: string | undefined): TradeOwner {
  const c = clean(code ?? "").toLowerCase();
  if (!c || c === "self" || c === "--") return "self";
  if (c === "sp" || c.startsWith("spouse")) return "spouse";
  if (c === "jt" || c.startsWith("joint")) return "joint";
  if (c === "dc" || c.startsWith("child") || c.startsWith("dependent")) return "child";
  return "unknown";
}

export function tradeTypeFrom(s: string): PoliticianTradeType {
  const t = clean(s).toLowerCase();
  if (t === "p" || t.startsWith("purchase")) return "buy";
  if (t === "s (partial)" || t.includes("partial")) return "partial-sell";
  if (t === "s" || t.startsWith("sale")) return "sell";
  if (t === "e" || t.startsWith("exchange")) return "exchange";
  return "other";
}

export function slug(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Pulls a ticker out of an asset name like "Apple Inc. - Common Stock (AAPL)". */
export function tickerFrom(name: string): string | undefined {
  const exch = /\b(?:NYSEARCA|NYSE|NASDAQ|BATS|CBOE)\s?:\s?([A-Z][A-Z.]{0,5})\b/.exec(name);
  if (exch) return exch[1];
  const all = [...name.matchAll(/\(([A-Z][A-Z0-9.\-/]{0,7})\)/g)];
  const t = all.at(-1)?.[1];
  if (!t) return undefined;
  return t.replace("/", ".");
}
