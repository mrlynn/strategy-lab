"use server";

import { addDayTrade, deleteDayTrade, saveDesk } from "@strategy-lab/db";
import { parseTickers, tradingDate, type DeskSettings } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

type Outcome = { ok: true } | { ok: false; error: string };

/** Saves the desk's layout and settings (quietly, as you change them). */
export async function saveDeskSettings(desk: DeskSettings): Promise<Outcome> {
  await requireSession();
  await saveDesk(getDb(), desk);
  return { ok: true };
}

/** Records a trade you made at your broker today. The app never places orders. */
export async function addTradeAction(input: {
  symbol: string;
  side: "buy" | "sell";
  shares: number;
  price: number;
}): Promise<Outcome> {
  await requireSession();
  const sym = parseTickers(input.symbol).symbols;
  if (sym.length !== 1) return { ok: false, error: "Type one ticker." };
  if (input.side !== "buy" && input.side !== "sell")
    return { ok: false, error: "Pick buy or sell." };
  const shares = Number(input.shares);
  const price = Number(input.price);
  if (!(shares > 0) || shares > 1e7) return { ok: false, error: "Type how many shares." };
  if (!(price > 0) || price > 1e7) return { ok: false, error: "Type the price you got." };
  const now = new Date();
  await addDayTrade(getDb(), {
    date: tradingDate(now.getTime()),
    symbol: sym[0]!,
    side: input.side,
    shares,
    price,
    time: now,
  });
  revalidatePath("/desk");
  return { ok: true };
}

export async function removeTradeAction(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown trade." };
  await deleteDayTrade(getDb(), new ObjectId(id));
  revalidatePath("/desk");
  return { ok: true };
}
