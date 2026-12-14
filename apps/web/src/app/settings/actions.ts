"use server";

import {
  clearNewsReadings,
  getAppSettings,
  clearOldJobs,
  enqueueJob,
  lastBarDates,
  resetOnboardingFlags,
  resetSettingsSection,
  saveSettingsSection,
  saveTickerSettings,
  stockProfilesCollection,
} from "@strategy-lab/db";
import {
  DEFAULT_PHONE,
  isSettingsSection,
  type AppSettings,
  type SettingsSection,
  type TickerSettings,
} from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { HIDDEN_NOTES_COOKIE } from "@/lib/page-notes";
import { tickerSettingsChanged } from "@/lib/desktop";
import { applyPhoneSettings } from "@/lib/phone/gateway";
import { forgetPhoneAccessCache } from "@/lib/phone/session";
import { requireSession } from "@/lib/session";

export type SettingsOutcome<K extends SettingsSection> =
  { ok: true; value: AppSettings[K] } | { ok: false; error: string };

/** Save one section of Settings. Values are checked and cleaned before they're stored. */
export async function saveSettings<K extends SettingsSection>(
  section: K,
  value: AppSettings[K],
): Promise<SettingsOutcome<K>> {
  await requireSession();
  if (!isSettingsSection(section)) return { ok: false, error: "Unknown settings section." };
  try {
    let input: unknown = value;
    // "Sign out every phone" moves this number on; a form can't move it back.
    if (section === "phone")
      input = { ...(value as object), pairGen: (await getAppSettings(getDb())).phone.pairGen };
    const saved = await saveSettingsSection(getDb(), section, input);
    if (section === "phone") {
      forgetPhoneAccessCache();
      await applyPhoneSettings({ on: saved.phone.on, port: saved.phone.port });
    }
    revalidatePath("/", "layout");
    return { ok: true, value: saved[section] };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Put one section back to how it came. */
export async function resetSettings<K extends SettingsSection>(
  section: K,
): Promise<SettingsOutcome<K>> {
  await requireSession();
  if (!isSettingsSection(section)) return { ok: false, error: "Unknown settings section." };
  if (section === "phone") {
    // Keep the "Sign out every phone" number: going back to it would let old phones back in.
    const pairGen = (await getAppSettings(getDb())).phone.pairGen;
    const saved = await saveSettingsSection(getDb(), "phone", { ...DEFAULT_PHONE, pairGen });
    forgetPhoneAccessCache();
    await applyPhoneSettings({ on: saved.phone.on, port: saved.phone.port });
    revalidatePath("/", "layout");
    return { ok: true, value: saved[section] };
  }
  const saved = await resetSettingsSection(getDb(), section);
  revalidatePath("/", "layout");
  return { ok: true, value: saved[section] };
}

export type ActionOutcome = { ok: true; message: string } | { ok: false; error: string };

/** Show the Start here checklist again, with its skipped steps asked afresh. */
export async function restartStartHere(): Promise<ActionOutcome> {
  await requireSession();
  await resetOnboardingFlags(getDb());
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: "Start here is back. Steps you've actually done (like a pot you started) stay ticked.",
  };
}

/** Unfold every "What this page means" note that was folded away. */
export async function showAllPageNotes(): Promise<ActionOutcome> {
  await requireSession();
  (await cookies()).delete(HIDDEN_NOTES_COOKIE);
  revalidatePath("/", "layout");
  return { ok: true, message: "Every page's explanation will show again." };
}

/** Forget the AI's news readings, so it reads everything afresh on the next check. */
export async function clearNewsAi(): Promise<ActionOutcome> {
  await requireSession();
  const { items, rollups } = await clearNewsReadings(getDb());
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: `Cleared ${items} AI readings and ${rollups} stock summaries. The next news check reads them again.`,
  };
}

/** Delete old background job records (the System page's history). */
export async function clearJobHistory(): Promise<ActionOutcome> {
  await requireSession();
  const n = await clearOldJobs(getDb());
  revalidatePath("/system");
  return {
    ok: true,
    message: n
      ? `Deleted ${n} finished jobs older than a week.`
      : "Nothing to clear: no finished jobs older than a week.",
  };
}

/**
 * Saves the ticker settings. Any ticker with no stored prices gets the same
 * look-up job the research page uses, so it fills in within a minute or so.
 */
export async function saveTicker(input: TickerSettings): Promise<{ downloading: string[] }> {
  await requireSession();
  const db = getDb();
  const saved = await saveTickerSettings(db, input);
  tickerSettingsChanged();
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
