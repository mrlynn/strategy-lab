"use server";

import {
  MANUAL_ACCOUNT,
  addHolding,
  addMyStocks,
  clearHoldings,
  deleteHolding,
  enqueueJob,
  importHoldings,
  updateHolding,
} from "@strategy-lab/db";
import { parsePortfolioCsv, parseTickers } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export type Outcome = { ok: true } | { ok: false; error: string };
export type ImportOutcome =
  | {
      ok: true;
      accounts: string[];
      added: number;
      updated: number;
      removed: number;
      newStocks: string[];
    }
  | { ok: false; error: string };

const MAX_FILE = 2_000_000;

function refresh() {
  for (const p of ["/holdings", "/stocks", "/today", "/assistant"]) revalidatePath(p);
}

/** Puts tickers on My stocks so their prices download and stay fresh. */
async function track(symbols: string[]): Promise<string[]> {
  const db = getDb();
  const queued = await addMyStocks(db, symbols);
  if (queued.length) await enqueueJob(db, "add-stocks", { symbols: queued }, { maxAttempts: 2 });
  return queued;
}

/**
 * Reads a portfolio file's text and saves what's in it. The file itself is
 * never stored or logged; only the positions it lists end up in the database.
 */
export async function importPortfolio(text: string, fileName: string): Promise<ImportOutcome> {
  await requireSession();
  if (text.length > MAX_FILE) return { ok: false, error: "That file is too big for a portfolio." };
  const parsed = parsePortfolioCsv(text);
  if (parsed.error) return { ok: false, error: parsed.error };
  const s = await importHoldings(getDb(), parsed, fileName || "portfolio.csv");
  const newStocks = await track(s.symbols);
  refresh();
  return {
    ok: true,
    accounts: s.accounts,
    added: s.added,
    updated: s.updated,
    removed: s.removed,
    newStocks,
  };
}

function cleanNumber(v: string | number | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

export async function addHoldingAction(input: {
  symbol: string;
  shares: string;
  costPerShare: string;
  account: string;
}): Promise<Outcome> {
  await requireSession();
  const { symbols } = parseTickers(input.symbol);
  if (symbols.length !== 1) return { ok: false, error: "Type one ticker, like AAPL or BRK.B." };
  const shares = cleanNumber(input.shares);
  if (shares == null || !(shares > 0))
    return { ok: false, error: "Shares must be a number above zero (fractions are fine)." };
  const cps = cleanNumber(input.costPerShare);
  if (cps != null && !(cps > 0))
    return { ok: false, error: "Price paid must be a number above zero, or left empty." };
  const account = input.account.trim().slice(0, 80) || MANUAL_ACCOUNT;
  await addHolding(getDb(), { account, symbol: symbols[0]!, shares, costPerShare: cps });
  await track(symbols);
  refresh();
  return { ok: true };
}

export async function editHoldingAction(
  id: string,
  input: { shares: string; costPerShare: string },
): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown holding." };
  const shares = cleanNumber(input.shares);
  if (shares == null || !(shares > 0))
    return { ok: false, error: "Shares must be a number above zero. To remove it, use Remove." };
  const cps = cleanNumber(input.costPerShare);
  if (cps != null && !(cps > 0))
    return { ok: false, error: "Price paid must be a number above zero, or left empty." };
  const ok = await updateHolding(getDb(), new ObjectId(id), { shares, costPerShare: cps });
  refresh();
  return ok ? { ok: true } : { ok: false, error: "That holding no longer exists." };
}

export async function removeHoldingAction(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown holding." };
  await deleteHolding(getDb(), new ObjectId(id));
  refresh();
  return { ok: true };
}

export async function forgetAllHoldings(): Promise<Outcome> {
  await requireSession();
  await clearHoldings(getDb());
  refresh();
  return { ok: true };
}
