import type {
  AssistantContext,
  Briefing,
  Conversation,
  ConversationSummary,
  Fact,
  SavedTurn,
} from "@strategy-lab/shared";
import { ObjectId, type Db } from "mongodb";
import { COLLECTIONS } from "./collections";

/**
 * Ask AI's memory: saved conversations and the daily briefing. Local MongoDB
 * only; nothing here leaves the Mac.
 */

export interface ConversationDoc extends Omit<Conversation, "id" | "createdAt" | "updatedAt"> {
  _id: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface BriefingDoc extends Omit<Briefing, "createdAt"> {
  _id: string; // the trading day (asOf)
  createdAt: Date;
}

export const aiConversationsCollection = (db: Db) =>
  db.collection<ConversationDoc>(COLLECTIONS.aiConversations);
export const aiBriefingsCollection = (db: Db) =>
  db.collection<BriefingDoc>(COLLECTIONS.aiBriefings);

/** Most turns kept in one conversation; older ones drop off the front. */
export const MAX_SAVED_TURNS = 40;

const oid = (id: string) => (ObjectId.isValid(id) ? new ObjectId(id) : null);

function toConversation(d: ConversationDoc): Conversation {
  const { _id, createdAt, updatedAt, ...rest } = d;
  return {
    ...rest,
    id: _id.toHexString(),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export async function createConversation(
  db: Db,
  input: { title: string; context: AssistantContext; sheetTitle: string; asOf: string | null },
  now = new Date(),
): Promise<string> {
  const _id = new ObjectId();
  await aiConversationsCollection(db).insertOne({
    _id,
    title: input.title.slice(0, 120),
    context: input.context,
    facts: [],
    sheetTitle: input.sheetTitle,
    asOf: input.asOf,
    turns: [],
    createdAt: now,
    updatedAt: now,
  });
  return _id.toHexString();
}

/** Adds a finished turn and replaces the conversation's facts with the latest sheet. */
export async function appendTurn(
  db: Db,
  id: string,
  turn: SavedTurn,
  facts: readonly Fact[],
  asOf: string | null,
  now = new Date(),
): Promise<boolean> {
  const _id = oid(id);
  if (!_id) return false;
  const r = await aiConversationsCollection(db).updateOne(
    { _id },
    {
      $push: { turns: { $each: [turn], $slice: -MAX_SAVED_TURNS } },
      $set: { facts: [...facts], updatedAt: now, ...(asOf ? { asOf } : {}) },
    },
  );
  return r.matchedCount === 1;
}

export async function getConversation(db: Db, id: string): Promise<Conversation | null> {
  const _id = oid(id);
  if (!_id) return null;
  const d = await aiConversationsCollection(db).findOne({ _id });
  return d ? toConversation(d) : null;
}

export async function listConversations(db: Db, limit = 50): Promise<ConversationSummary[]> {
  const docs = await aiConversationsCollection(db)
    .aggregate<{
      _id: ObjectId;
      title: string;
      context: AssistantContext;
      turns: number;
      updatedAt: Date;
    }>([
      { $match: { "turns.0": { $exists: true } } },
      { $sort: { updatedAt: -1 } },
      { $limit: limit },
      { $project: { title: 1, context: 1, updatedAt: 1, turns: { $size: "$turns" } } },
    ])
    .toArray();
  return docs.map((d) => ({
    id: d._id.toHexString(),
    title: d.title,
    context: d.context,
    turns: d.turns,
    updatedAt: d.updatedAt.toISOString(),
  }));
}

export async function renameConversation(db: Db, id: string, title: string): Promise<void> {
  const _id = oid(id);
  if (_id)
    await aiConversationsCollection(db).updateOne(
      { _id },
      { $set: { title: title.trim().slice(0, 120) || "Untitled" } },
    );
}

export async function deleteConversation(db: Db, id: string): Promise<void> {
  const _id = oid(id);
  if (_id) await aiConversationsCollection(db).deleteOne({ _id });
}

/**
 * "today" is the Today page's personal briefing; "market" is the market hub's
 * "Today's story". One of each per trading day.
 */
export type BriefingKind = "today" | "market";

const briefingId = (asOf: string, kind: BriefingKind) =>
  kind === "market" ? `market:${asOf}` : asOf;
const KIND_IDS: Record<BriefingKind, RegExp> = { today: /^\d/, market: /^market:/ };

export async function getBriefing(
  db: Db,
  asOf: string,
  kind: BriefingKind = "today",
): Promise<Briefing | null> {
  const d = await aiBriefingsCollection(db).findOne({ _id: briefingId(asOf, kind) });
  if (!d) return null;
  const { _id, createdAt, ...rest } = d;
  void _id;
  return { ...rest, createdAt: createdAt.toISOString() };
}

export async function latestBriefing(
  db: Db,
  kind: BriefingKind = "today",
): Promise<Briefing | null> {
  const d = await aiBriefingsCollection(db)
    .find({ _id: KIND_IDS[kind] })
    .sort({ _id: -1 })
    .limit(1)
    .next();
  return d ? getBriefing(db, d.asOf, kind) : null;
}

export async function saveBriefing(
  db: Db,
  b: Omit<Briefing, "createdAt">,
  now = new Date(),
  kind: BriefingKind = "today",
) {
  await aiBriefingsCollection(db).replaceOne(
    { _id: briefingId(b.asOf, kind) },
    { ...b, createdAt: now },
    { upsert: true },
  );
  // Keep a couple of weeks of each kind.
  const old = await aiBriefingsCollection(db)
    .find({ _id: KIND_IDS[kind] }, { projection: { _id: 1 } })
    .sort({ _id: -1 })
    .skip(14)
    .toArray();
  if (old.length)
    await aiBriefingsCollection(db).deleteMany({ _id: { $in: old.map((o) => o._id) } });
}

/** What the optional cloud model cost in one calendar month (local time). */
export interface AiUsageMonth {
  month: string; // "2026-12"
  costUsd: number;
  questions: number;
  inputTokens: number;
  outputTokens: number;
}

interface AiUsageDoc extends Omit<AiUsageMonth, "month"> {
  _id: string;
  updatedAt: Date;
}

export const aiUsageCollection = (db: Db) => db.collection<AiUsageDoc>(COLLECTIONS.aiUsage);

export function usageMonth(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export async function getAiUsage(db: Db, month = usageMonth()): Promise<AiUsageMonth> {
  const d = await aiUsageCollection(db).findOne({ _id: month });
  return {
    month,
    costUsd: d?.costUsd ?? 0,
    questions: d?.questions ?? 0,
    inputTokens: d?.inputTokens ?? 0,
    outputTokens: d?.outputTokens ?? 0,
  };
}

/** Adds one question's cost to its month. */
export async function addAiUsage(
  db: Db,
  add: { costUsd: number; inputTokens: number; outputTokens: number },
  month = usageMonth(),
): Promise<void> {
  await aiUsageCollection(db).updateOne(
    { _id: month },
    {
      $inc: {
        costUsd: add.costUsd,
        questions: 1,
        inputTokens: add.inputTokens,
        outputTokens: add.outputTokens,
      },
      $set: { updatedAt: new Date() },
    },
    { upsert: true },
  );
}
