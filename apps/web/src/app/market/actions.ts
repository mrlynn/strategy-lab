"use server";

import { enqueueJob, jobsCollection } from "@strategy-lab/db";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

/** "Update now" on the market hub: index levels, yields, oil, Bitcoin, headlines, earnings. */
export async function refreshMarketNow(): Promise<{ ok: true }> {
  await requireSession();
  const db = getDb();
  const busy = await jobsCollection(db).countDocuments({
    type: "refresh-market",
    status: { $in: ["queued", "running"] },
  });
  if (!busy) await enqueueJob(db, "refresh-market", {}, { maxAttempts: 1 });
  revalidatePath("/market");
  return { ok: true };
}
