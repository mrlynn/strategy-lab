import "server-only";
import os from "node:os";
import Anthropic from "@anthropic-ai/sdk";
import { ANSWER_LENGTHS, type AiSettings } from "@strategy-lab/shared";
import { loadSettings } from "../settings";

/**
 * A local language model through Ollama's HTTP API (free, runs on this computer,
 * nothing leaves the machine). The model, "think first" and answer length are
 * chosen on Settings > Ask AI. .env.local still works as the fallback:
 *   OLLAMA_HOST  default http://localhost:11434
 *   AI_MODEL     used when Settings says "Automatic"; else the best installed model, Qwen 4 first
 *   AI_THINK     "true" turns "think first" on until it's changed in Settings
 */

export const OLLAMA_HOST = (process.env.OLLAMA_HOST || "http://localhost:11434").replace(/\/$/, "");

// Best first, when AI_MODEL isn't set. Qwen 4 needs a Mac with about 48 GB of
// memory; Gemma 4 comes in sizes that fit smaller Macs and also uses tools.
export const PREFERRED = [
  /^qwen4/,
  /^qwen3\.8/,
  /^gemma4:31b/,
  /^gemma4:26b/,
  /^qwen3\.5:35b/,
  /^gemma4:12b/,
  /^gemma4/,
  /^gemma3:27b/,
  /^qwen3\.5/,
  /^qwen3/,
  /^gemma/,
  /^llama/,
];

/**
 * How long Ollama keeps a model in memory after its last answer. Loading a big
 * model takes up to a minute, so it stays for half an hour (AI_KEEP_ALIVE
 * overrides, in Ollama's format: "1h", "-1" for always).
 */
export const KEEP_ALIVE = process.env.AI_KEEP_ALIVE?.trim() || "30m";

/** Models in memory right now (Ollama's /api/ps), or null when Ollama can't be reached. */
export async function loadedModels(): Promise<string[] | null> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/ps`, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const { models } = (await res.json()) as { models?: { name: string; model?: string }[] };
    return (models ?? []).flatMap((m) => [m.name, m.model ?? m.name]);
  } catch {
    return null;
  }
}

/**
 * Starts loading a model into memory without asking it anything (an empty
 * request), so the first real question doesn't wait for the load. Returns
 * at once; the load carries on in Ollama.
 */
export function warmModel(model: string): void {
  void fetch(`${OLLAMA_HOST}/api/generate`, {
    method: "POST",
    body: JSON.stringify({ model, keep_alive: KEEP_ALIVE }),
  })
    .then((r) => r.body?.cancel())
    .catch(() => {});
}

/** Small, quick models that can write a first take while the big one works, best first. */
export const QUICK_PREFERRED = [
  /^qwen3\.5:9b/,
  /^qwen3:8b/,
  /^gemma4:e4b/,
  /^qwen3:4b/,
  /^gemma3:4b/,
  /^llama3\.2/,
  /^gemma4:12b/,
  /^gemma3:12b/,
];

/**
 * The model for the quick first take: the one picked in Settings, else the
 * best small model installed. None when the main model is already small
 * (then it's quick on its own) or nothing smaller is installed.
 */
export function pickQuickModel(
  main: string | null,
  installed: readonly string[],
  sizes: Readonly<Record<string, number>>,
  chosen: string | null,
): string | null {
  if (!main) return null;
  if (chosen) return installed.includes(chosen) && chosen !== main ? chosen : null;
  const mainSize = sizes[main] ?? 0;
  if (mainSize && mainSize < 12 * 1024 ** 3) return null;
  for (const re of QUICK_PREFERRED) {
    const hit = installed.find((n) => re.test(n) && n !== main);
    if (hit && (!mainSize || (sizes[hit] ?? 0) < mainSize / 2)) return hit;
  }
  return null;
}

/** What to pull for a Mac with this much memory, biggest that fits comfortably. */
export function suggestedModel(memoryGb: number): { name: string; why: string } {
  if (memoryGb >= 48)
    return { name: "qwen4", why: "the best local model for Ask AI; it needs about 40 GB free" };
  if (memoryGb >= 24)
    return { name: "gemma4:26b", why: "a strong mid-size model that fits in 24 to 47 GB" };
  if (memoryGb >= 16) return { name: "gemma4:12b", why: "the best fit for 16 GB of memory" };
  return { name: "gemma4:e4b", why: "small enough for 8 GB of memory; answers are simpler" };
}

/**
 * Context window for answers: how much the model can read at once (the fact
 * sheet, lookups and the conversation). 32K by default; 16K on Macs with less
 * than 24 GB, where a long window eats the memory the model needs. AI_CONTEXT
 * in .env.local overrides it.
 */
export function answerContext(memoryGb = os.totalmem() / 1024 ** 3): number {
  const env = Number(process.env.AI_CONTEXT);
  if (Number.isFinite(env) && env >= 4096) return Math.min(Math.round(env), 262_144);
  return memoryGb < 24 ? 16_384 : ANSWER_CONTEXT;
}

/** Context window for answers that may include lookups, on a Mac with room for it. */
export const ANSWER_CONTEXT = 32768;

const contextLimits = new Map<string, number | null>();

/** The model's own longest context, from Ollama (cached), so we never ask for more. */
async function modelContextLimit(model: string): Promise<number | null> {
  if (contextLimits.has(model)) return contextLimits.get(model)!;
  let limit: number | null = null;
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/show`, {
      method: "POST",
      body: JSON.stringify({ model }),
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const info =
        ((await res.json()) as { model_info?: Record<string, unknown> }).model_info ?? {};
      const key = Object.keys(info).find((k) => k.endsWith(".context_length"));
      if (key && typeof info[key] === "number") limit = info[key];
    }
  } catch {
    limit = null;
  }
  contextLimits.set(model, limit);
  return limit;
}

export interface AiStatus {
  available: boolean;
  host: string;
  /** The model that will answer, if any. */
  model: string | null;
  installed: string[];
  /** Download size of each installed model, in bytes (about what it needs in memory). */
  sizes: Record<string, number>;
  /** This Mac's memory, in GB. */
  memoryGb: number;
  /** What's wrong and how to fix it, when not available. */
  problem?: string;
  /** Settings > Ask AI, with AI_THINK applied when never saved. */
  settings: AiSettings;
  /** The model "Automatic" would pick. */
  automatic: string | null;
  /** The small model that writes a quick first take, when that's on and one fits. */
  quickModel: string | null;
}

/** The Settings page's choices; AI_THINK counts until think mode is saved there. */
export async function aiSettings(): Promise<AiSettings> {
  const s = (await loadSettings()).ai;
  return s.think || process.env.AI_THINK !== "true" ? s : { ...s, think: true };
}

async function installedModels(): Promise<{ name: string; size: number }[] | null> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const { models } = (await res.json()) as {
      models: { name: string; size?: number; remote_host?: string }[];
    };
    return models
      .filter((m) => !m.remote_host && !m.name.endsWith(":cloud")) // local only: cloud models aren't free
      .filter((m) => !/embed|tts|llava/i.test(m.name))
      .map((m) => ({ name: m.name, size: m.size ?? 0 }));
  } catch {
    return null;
  }
}

export async function aiStatus(): Promise<AiStatus> {
  const s = await baseStatus();
  return {
    ...s,
    quickModel:
      s.available && s.settings.quickTake
        ? pickQuickModel(s.model, s.installed, s.sizes, s.settings.quickModel)
        : null,
  };
}

async function baseStatus(): Promise<Omit<AiStatus, "quickModel">> {
  const [models, settings] = await Promise.all([installedModels(), aiSettings()]);
  const base = {
    host: OLLAMA_HOST,
    settings,
    sizes: Object.fromEntries((models ?? []).map((m) => [m.name, m.size])),
    memoryGb: Math.round(os.totalmem() / 1024 ** 3),
  };
  const installed = models?.map((m) => m.name) ?? null;
  if (installed == null)
    return {
      ...base,
      available: false,
      model: null,
      automatic: null,
      installed: [],
      problem: `Couldn't reach Ollama at ${OLLAMA_HOST}. Open the Ollama app (or run \`ollama serve\`) and reload.`,
    };
  const rank = (n: string) => {
    const i = PREFERRED.findIndex((re) => re.test(n));
    return i === -1 ? PREFERRED.length : i;
  };
  const envModel = process.env.AI_MODEL?.trim();
  const envHit = envModel
    ? installed.find((n) => n === envModel || n === `${envModel}:latest`)
    : undefined;
  const automatic = envHit ?? [...installed].sort((a, b) => rank(a) - rank(b))[0] ?? null;
  const wanted = settings.model;
  if (wanted) {
    const hit = installed.find((n) => n === wanted || n === `${wanted}:latest`);
    return hit
      ? { ...base, available: true, model: hit, automatic, installed }
      : {
          ...base,
          available: false,
          model: null,
          automatic,
          installed,
          problem: `Settings picks ${wanted}, but Ollama doesn't have it. Run \`ollama pull ${wanted}\`, or pick another model in Settings > Ask AI.`,
        };
  }
  if (envModel && !envHit)
    return {
      ...base,
      available: false,
      model: null,
      automatic: null,
      installed,
      problem: `AI_MODEL is ${envModel}, but Ollama doesn't have it. Run \`ollama pull ${envModel}\`, or pick a model in Settings > Ask AI.`,
    };
  return automatic
    ? { ...base, available: true, model: automatic, automatic, installed }
    : {
        ...base,
        available: false,
        model: null,
        automatic: null,
        installed,
        problem:
          "Ollama is running but has no chat model. Run `ollama pull qwen4` (or a smaller one, like `ollama pull qwen3:8b`).",
      };
}

export interface ToolCall {
  /** Set by models that number their calls (Claude); results quote it back. */
  id?: string;
  function: { name: string; arguments: Record<string, unknown> };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** Base64 image bytes for local vision models only. */
  images?: string[];
  /** On an assistant message: the lookups it asked for. */
  tool_calls?: ToolCall[];
  /** On a tool message: which lookup this is the result of. */
  tool_name?: string;
  tool_call_id?: string;
  /** On an assistant message from a cloud model: its reply exactly as sent, to send back. */
  raw?: unknown;
}

/** One model reply: streamed text, then any lookups it asked for. */
export type RoundFn = (opts: RoundOptions) => AsyncGenerator<RoundEvent>;

/**
 * Text as it's written, the model's private reasoning as it thinks (thinking
 * models, local only), or the lookups asked for (with the reply as sent, for
 * cloud models).
 */
export type RoundEvent =
  { text: string } | { thinking: string } | { calls: ToolCall[]; raw?: unknown };

export interface RoundOptions {
  model: string;
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  temperature?: number;
  signal?: AbortSignal;
  think?: boolean;
  maxTokens?: number;
}

/** A tool as Ollama wants it described. */
export interface ToolDefinition {
  type: "function";
  function: { name: string; description: string; parameters: object };
}

/** The model can't use tools (Ollama says so): the caller falls back to a JSON plan. */
export class NoToolSupportError extends Error {}

/**
 * One reply from the model, streamed: text as it's written, then any lookups
 * it asked for. Thinking (when on) is dropped.
 */
export async function* chatRound(opts: RoundOptions): AsyncGenerator<RoundEvent> {
  const limit = await modelContextLimit(opts.model);
  const numCtx = Math.min(answerContext(), limit ?? Infinity);
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    signal: opts.signal,
    body: JSON.stringify({
      model: opts.model,
      stream: true,
      think: opts.think ?? false,
      keep_alive: KEEP_ALIVE,
      options: {
        temperature: opts.temperature ?? 0.3,
        num_ctx: numCtx,
        num_predict: opts.maxTokens ?? ANSWER_LENGTHS.normal.maxTokens,
      },
      messages: opts.messages.map(({ raw: _raw, tool_call_id: _id, ...m }) => m),
      ...(opts.tools?.length ? { tools: opts.tools } : {}),
    }),
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    if (opts.tools?.length && /does not support tools/i.test(text))
      throw new NoToolSupportError(text.slice(0, 200));
    throw new Error(`Ollama error ${res.status}: ${text.slice(0, 300)}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const calls: ToolCall[] = [];
  const piece = (line: string): { text: string; thinking: string } => {
    if (!line.trim()) return { text: "", thinking: "" };
    const d = JSON.parse(line) as {
      message?: { content?: string; thinking?: string; tool_calls?: ToolCall[] };
      error?: string;
    };
    if (d.error) throw new Error(`Ollama error: ${d.error.slice(0, 300)}`);
    if (d.message?.tool_calls?.length) calls.push(...d.message.tool_calls);
    return { text: d.message?.content ?? "", thinking: d.message?.thinking ?? "" };
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const p = piece(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      if (p.thinking) yield { thinking: p.thinking };
      if (p.text) yield { text: p.text };
    }
  }
  const rest = piece(buf);
  if (rest.thinking) yield { thinking: rest.thinking };
  if (rest.text) yield { text: rest.text };
  if (calls.length) yield { calls };
}

/**
 * One answer constrained to a JSON Schema (Ollama turns the schema into a
 * grammar, so the output always parses). Returns the raw JSON text.
 */
export async function chatJson(opts: {
  model: string;
  system: string;
  user: string;
  schema: object;
  temperature?: number;
  signal?: AbortSignal;
  numCtx?: number;
}): Promise<string> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    signal: opts.signal,
    body: JSON.stringify({
      model: opts.model,
      stream: false,
      format: opts.schema,
      // Thinking before constrained JSON mostly adds wait.
      think: false,
      keep_alive: KEEP_ALIVE,
      options: {
        temperature: opts.temperature ?? 0.2,
        num_ctx: opts.numCtx ?? 8192,
        num_predict: 1500,
      },
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: `${opts.user}\n\nRespond only with JSON matching the schema.` },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Ollama error ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = (await res.json()) as { message?: { content?: string } };
  return data.message?.content ?? "";
}

/** Turns a failed call into a sentence that says what to do. */
export function describeAiError(err: unknown): string {
  if (
    err instanceof Anthropic.AuthenticationError ||
    err instanceof Anthropic.PermissionDeniedError
  )
    return "Anthropic refused the API key. Check ANTHROPIC_API_KEY in .env.local, or switch the cloud model off in Settings > Ask AI.";
  if (err instanceof Anthropic.RateLimitError)
    return "The cloud model is busy (rate limited). Wait a minute and try again.";
  if (err instanceof Anthropic.APIConnectionError)
    return "Couldn't reach Anthropic's API. Check the internet connection, or switch the cloud model off in Settings > Ask AI.";
  if (err instanceof Anthropic.APIError)
    return `The cloud model had a problem (${err.status ?? "no status"}): ${err.message.slice(0, 200)}`;
  if (
    err instanceof TypeError ||
    (err instanceof Error && /fetch failed|ECONNREFUSED/.test(err.message))
  )
    return `Couldn't reach Ollama at ${OLLAMA_HOST}. Open the Ollama app (or run \`ollama serve\`) and try again.`;
  if (err instanceof Error && err.name === "TimeoutError")
    return "The model took too long. The first question after a while loads the model into memory, which can take a minute; try again.";
  return err instanceof Error ? err.message : String(err);
}

/** Ask Ollama rather than guessing vision support from a model name. */
export async function supportsVision(model: string, signal?: AbortSignal): Promise<boolean> {
  const response = await fetch(`${OLLAMA_HOST}/api/show`, {
    method: "POST",
    body: JSON.stringify({ model }),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(5000)])
      : AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Could not check the local model's image support. Try again.");
  const info = (await response.json()) as { capabilities?: string[] };
  return info.capabilities?.includes("vision") ?? false;
}
