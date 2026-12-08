"use server";

import {
  enqueueJob,
  lastBarDates,
  saveTickerSettings,
  stockProfilesCollection,
} from "@strategy-lab/db";
import type { TickerSettings } from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

/**
 * Saves the ticker settings. Any ticker with no stored prices gets the same
 * look-up job the research page uses, so it fills in within a minute or so.
 */
export async function saveTicker(input: TickerSettings): Promise<{ downloading: string[] }> {
  await requireSession();
  const db = getDb();
  const saved = await saveTickerSettings(db, input);
  const last = await lastBarDates(db, saved.symbols);
  const missing = saved.symbols.filter((s) => last[s] == null);
  const notFound = new Set(
    (
      await stockProfilesCollection(db)
        .find({ symbol: { $in: missing }, notFound: true }, { projection: { symbol: 1 } })
        .toArray()
    ).map((d) => d.symbol),
  );
  const today = new Date().toISOString().slice(0, 10);
  const downloading: string[] = [];
  for (const symbol of missing) {
    if (notFound.has(symbol)) continue;
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${today}`, maxAttempts: 1 },
    );
    downloading.push(symbol);
  }
  revalidatePath("/", "layout");
  return { downloading };
}
