"use server";

import { enqueueJob, setScreenerState } from "@strategy-lab/db";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

/**
 * Switches the screener on: the worker downloads S&P 500 prices now and keeps
 * them fresh every evening after that.
 */
export async function setUpScreener(): Promise<void> {
  await requireSession();
  const db = getDb();
  const now = new Date();
  await setScreenerState(db, { enabledAt: now });
  const tradingDate = now.toISOString().slice(0, 10);
  await enqueueJob(
    db,
    "refresh-screener",
    { tradingDate },
    { dedupeKey: `refresh-screener:setup:${now.toISOString().slice(0, 13)}`, maxAttempts: 2 },
  );
  revalidatePath("/research");
}
