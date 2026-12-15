"use server";

import {
  addTaxBuy,
  addTaxSale,
  clearTaxRecords,
  deleteTaxBuy,
  deleteTaxSale,
  importTaxFile,
  saveTaxProfile,
  updateTaxSale,
} from "@strategy-lab/db";
import {
  findDate,
  parseAmount,
  parseTaxFile,
  parseTickers,
  type FilingStatus,
} from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export type Outcome = { ok: true } | { ok: false; error: string };
export type TaxImportOutcome =
  | { ok: true; salesAdded: number; buysAdded: number; duplicates: number }
  | { ok: false; error: string };

const refresh = () => {
  revalidatePath("/taxes");
  revalidatePath("/taxes/import");
};

/** Re-reads the file text on the server (never trusting the browser's preview) and saves it. */
export async function importTaxFileAction(
  text: string,
  fileName: string,
): Promise<TaxImportOutcome> {
  await requireSession();
  if (text.length > 10_000_000) return { ok: false, error: "That file is too big for the lab." };
  const parsed = parseTaxFile(text);
  if (parsed.error) return { ok: false, error: parsed.error };
  const r = await importTaxFile(getDb(), parsed, fileName.slice(0, 200));
  refresh();
  return { ok: true, ...r };
}

export interface ProfileForm {
  filingStatus: FilingStatus;
  wages: string;
  stateName: string;
  stateRatePct: string;
  carryShort: string;
  carryLong: string;
  countFoundWashSales: boolean;
}

export async function saveProfileAction(f: ProfileForm): Promise<Outcome> {
  await requireSession();
  const amount = (s: string) => (s.trim() ? parseAmount(s) : null);
  const wages = amount(f.wages);
  if (f.wages.trim() && (wages == null || wages < 0))
    return { ok: false, error: "Pay should be a dollar amount, like 120000." };
  const rate = amount(f.stateRatePct);
  if (rate == null || rate < 0 || rate > 20)
    return { ok: false, error: "State rate should be a percentage between 0 and 20, like 3.07." };
  await saveTaxProfile(getDb(), {
    filingStatus: f.filingStatus,
    wages,
    stateName: f.stateName,
    stateRate: rate / 100,
    carryover: {
      short: Math.abs(amount(f.carryShort) ?? 0),
      long: Math.abs(amount(f.carryLong) ?? 0),
    },
    countFoundWashSales: f.countFoundWashSales,
  });
  refresh();
  return { ok: true };
}

export interface SaleForm {
  symbol: string;
  shares: string;
  acquired: string;
  sold: string;
  proceeds: string;
  cost: string;
}

function readSale(f: SaleForm) {
  const { symbols } = parseTickers(f.symbol);
  if (symbols.length !== 1) return { error: "Type one ticker, like MSFT." } as const;
  const shares = parseAmount(f.shares);
  if (!(shares != null && shares > 0))
    return { error: "Shares should be a number above zero." } as const;
  const sold = findDate(f.sold)?.date;
  if (!sold) return { error: "Couldn't read the date sold. Try 3/15/2026." } as const;
  const acquired = f.acquired.trim() ? (findDate(f.acquired)?.date ?? undefined) : null;
  if (acquired === undefined)
    return { error: "Couldn't read the date bought. Try 3/15/2025." } as const;
  if (acquired && acquired > sold)
    return { error: "The date bought is after the date sold." } as const;
  const proceeds = parseAmount(f.proceeds);
  if (proceeds == null || proceeds < 0)
    return { error: "Type what you got for the shares, in dollars." } as const;
  const cost = f.cost.trim() ? parseAmount(f.cost) : null;
  if (f.cost.trim() && (cost == null || cost < 0))
    return { error: "Price paid should be a dollar amount, or empty if you don't know." } as const;
  return { sale: { symbol: symbols[0]!, shares, sold, acquired, proceeds, cost } } as const;
}

export async function addSaleAction(f: SaleForm): Promise<Outcome> {
  await requireSession();
  const r = readSale(f);
  if ("error" in r) return { ok: false, error: r.error! };
  await addTaxSale(getDb(), {
    ...r.sale,
    account: "My holdings",
    washDisallowed: 0,
    termHint: null,
  });
  refresh();
  return { ok: true };
}

export async function updateSaleAction(id: string, f: SaleForm): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown sale." };
  const r = readSale(f);
  if ("error" in r) return { ok: false, error: r.error! };
  const ok = await updateTaxSale(getDb(), new ObjectId(id), r.sale);
  refresh();
  return ok ? { ok: true } : { ok: false, error: "That sale no longer exists." };
}

export async function deleteSaleAction(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown sale." };
  await deleteTaxSale(getDb(), new ObjectId(id));
  refresh();
  return { ok: true };
}

export interface BuyForm {
  symbol: string;
  shares: string;
  date: string;
  price: string;
}

export async function addBuyAction(f: BuyForm): Promise<Outcome> {
  await requireSession();
  const { symbols } = parseTickers(f.symbol);
  if (symbols.length !== 1) return { ok: false, error: "Type one ticker, like MSFT." };
  const shares = parseAmount(f.shares);
  if (!(shares != null && shares > 0))
    return { ok: false, error: "Shares should be a number above zero." };
  const date = findDate(f.date)?.date;
  if (!date) return { ok: false, error: "Couldn't read the date. Try 3/15/2026." };
  const price = f.price.trim() ? parseAmount(f.price) : null;
  if (f.price.trim() && (price == null || price < 0))
    return { ok: false, error: "Price should be a dollar amount per share." };
  await addTaxBuy(getDb(), { symbol: symbols[0]!, shares, date, price, account: "My holdings" });
  refresh();
  return { ok: true };
}

export async function deleteBuyAction(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown buy." };
  await deleteTaxBuy(getDb(), new ObjectId(id));
  refresh();
  return { ok: true };
}

export async function clearTaxRecordsAction(): Promise<Outcome> {
  await requireSession();
  await clearTaxRecords(getDb());
  refresh();
  return { ok: true };
}
