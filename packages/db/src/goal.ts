import type { Db } from "mongodb";
import { normalizeGoal, type GoalSettings } from "@strategy-lab/shared";
import { appStateCollection } from "./collections";

const ID = "goal";

/** The saved money goal, or null if it was never set. */
export async function getGoal(db: Db): Promise<GoalSettings | null> {
  const doc = await appStateCollection(db).findOne({ _id: ID });
  return doc?.goal ? normalizeGoal(doc.goal) : null;
}

export async function saveGoal(db: Db, input: Partial<GoalSettings>): Promise<GoalSettings> {
  const goal = normalizeGoal(input);
  await appStateCollection(db).updateOne(
    { _id: ID },
    { $set: { goal, updatedAt: new Date() } },
    { upsert: true },
  );
  return goal;
}
