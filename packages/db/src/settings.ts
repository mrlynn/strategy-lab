import type { Db } from "mongodb";
import {
  cleanSettings,
  cleanSettingsSection,
  type AppSettings,
  type SettingsSection,
} from "@strategy-lab/shared";
import { appStateCollection } from "./collections";

const ID = "settings";

/** Everything on the Settings page, with defaults for anything never saved. */
export async function getAppSettings(db: Db): Promise<AppSettings> {
  const doc = await appStateCollection(db).findOne({ _id: ID });
  return cleanSettings(doc?.settings);
}

/** Save one section (cleaned first) and return the whole, saved settings. */
export async function saveSettingsSection<K extends SettingsSection>(
  db: Db,
  section: K,
  value: unknown,
): Promise<AppSettings> {
  const clean = cleanSettingsSection(section, value);
  await appStateCollection(db).updateOne(
    { _id: ID },
    { $set: { [`settings.${section}`]: clean, updatedAt: new Date() } },
    { upsert: true },
  );
  return getAppSettings(db);
}

/** Put one section back to its defaults. */
export async function resetSettingsSection(db: Db, section: SettingsSection): Promise<AppSettings> {
  await appStateCollection(db).updateOne(
    { _id: ID },
    { $unset: { [`settings.${section}`]: "" }, $set: { updatedAt: new Date() } },
    { upsert: true },
  );
  return getAppSettings(db);
}
