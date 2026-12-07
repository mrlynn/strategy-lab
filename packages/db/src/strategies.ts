import { createHash } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { canonicalJson, validateStrategy } from "@strategy-lab/engine";
import type { StrategySpec } from "@strategy-lab/shared";
import {
  strategiesCollection,
  strategyVersionsCollection,
  type StrategyDoc,
  type StrategyVersionDoc,
} from "./collections";

export function contentHash(spec: StrategySpec): string {
  return `sha256:${createHash("sha256").update(canonicalJson(spec)).digest("hex")}`;
}

export interface SaveResult {
  strategyId: ObjectId;
  versionId: ObjectId;
  version: number;
  created: boolean;
}

/**
 * Save a strategy's rules as a new immutable version (S4). Saving rules
 * identical to the latest version is a no-op and returns that version.
 * Invalid rules are refused with the validator's plain-English messages.
 */
export async function saveStrategyVersion(
  db: Db,
  input: {
    name: string;
    description?: string;
    spec: StrategySpec;
    changeNote?: string;
    /** Save into this strategy (renaming it if the name changed) instead of looking it up by name. */
    strategyId?: ObjectId | string;
  },
  now: Date = new Date(),
): Promise<SaveResult> {
  const check = validateStrategy(input.spec);
  if (!check.ok) {
    throw new Error(
      `The strategy has problems:\n${check.errors.map((e) => `  - ${e.path}: ${e.message}`).join("\n")}`,
    );
  }
  const hash = contentHash(input.spec);
  const strategies = strategiesCollection(db);
  const versions = strategyVersionsCollection(db);

  let strategy: StrategyDoc | null;
  if (input.strategyId) {
    const id =
      typeof input.strategyId === "string" ? new ObjectId(input.strategyId) : input.strategyId;
    strategy = await strategies.findOne({ _id: id });
    if (!strategy) throw new Error("That strategy no longer exists.");
    if (
      strategy.name !== input.name ||
      (strategy.description ?? "") !== (input.description ?? "")
    ) {
      const clash = await strategies.findOne({ name: input.name, _id: { $ne: id } });
      if (clash)
        throw new Error(
          `Another strategy is already called "${input.name}". Pick a different name.`,
        );
      await strategies.updateOne(
        { _id: id },
        { $set: { name: input.name, description: input.description ?? "", updatedAt: now } },
      );
      strategy = { ...strategy, name: input.name, description: input.description ?? "" };
    }
  } else {
    strategy = await strategies.findOne({ name: input.name });
  }
  if (!strategy) {
    const doc: StrategyDoc = {
      _id: new ObjectId(),
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      latestVersion: 0,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    };
    await strategies.insertOne(doc);
    strategy = doc;
  }

  const latest = await versions.findOne({ strategyId: strategy._id }, { sort: { version: -1 } });
  if (latest && latest.contentHash === hash) {
    return {
      strategyId: strategy._id,
      versionId: latest._id,
      version: latest.version,
      created: false,
    };
  }
  const version = (latest?.version ?? 0) + 1;
  const doc: StrategyVersionDoc = {
    _id: new ObjectId(),
    strategyId: strategy._id,
    version,
    parentVersion: latest?.version ?? null,
    schemaVersion: 1,
    contentHash: hash,
    ...(input.changeNote ? { changeNote: input.changeNote } : {}),
    maxLookback: check.maxLookback,
    spec: input.spec,
    createdAt: now,
  };
  await versions.insertOne(doc);
  await strategies.updateOne(
    { _id: strategy._id },
    { $set: { latestVersion: version, updatedAt: now } },
  );
  return { strategyId: strategy._id, versionId: doc._id, version, created: true };
}

export async function getStrategyVersion(
  db: Db,
  id: ObjectId | string,
): Promise<StrategyVersionDoc | null> {
  return strategyVersionsCollection(db).findOne({
    _id: typeof id === "string" ? new ObjectId(id) : id,
  });
}
