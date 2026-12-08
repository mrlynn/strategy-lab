import type { Db } from "mongodb";
import {
  onboardingProgress,
  type OnboardingFacts,
  type OnboardingFlags,
  type OnboardingProgress,
} from "@strategy-lab/shared";
import {
  appStateCollection,
  followsCollection,
  myStocksCollection,
  potsCollection,
} from "./collections";

const ID = "onboarding";

export async function getOnboardingFlags(db: Db): Promise<OnboardingFlags> {
  const doc = await appStateCollection(db).findOne({ _id: ID });
  if (!doc) return {};
  const { _id, ...flags } = doc;
  void _id;
  return flags as OnboardingFlags;
}

export async function setOnboardingFlags(db: Db, flags: Partial<OnboardingFlags>): Promise<void> {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};
  for (const [k, v] of Object.entries(flags)) {
    if (v === undefined || v === false) unset[k] = "";
    else set[k] = v;
  }
  await appStateCollection(db).updateOne(
    { _id: ID },
    {
      ...(Object.keys(set).length ? { $set: set } : {}),
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
    { upsert: true },
  );
}

export async function onboardingFacts(db: Db): Promise<OnboardingFacts> {
  const [stocks, longTermStocks, activePots, follows] = await Promise.all([
    myStocksCollection(db).countDocuments({}),
    myStocksCollection(db).countDocuments({ longTerm: true }),
    potsCollection(db).countDocuments({ status: "active" }),
    followsCollection(db).countDocuments({}),
  ]);
  return { stocks, longTermStocks, activePots, follows };
}

export async function loadOnboarding(
  db: Db,
): Promise<{ facts: OnboardingFacts; flags: OnboardingFlags; progress: OnboardingProgress }> {
  const [facts, flags] = await Promise.all([onboardingFacts(db), getOnboardingFlags(db)]);
  return { facts, flags, progress: onboardingProgress(facts, flags) };
}

/** Forget the Start here choices (skips and "Got it"), so the checklist asks again. */
export async function resetOnboardingFlags(db: Db): Promise<void> {
  await appStateCollection(db).deleteOne({ _id: ID });
}
