import "server-only";
import { ANSWER_LENGTHS, type AiSettings } from "@strategy-lab/shared";
import { loadSettings } from "../settings";

/**
 * A local language model through Ollama's HTTP API (free, runs on this Mac,
 * nothing leaves the machine). The model, "think first" and answer length are
 * chosen on Settings > Ask AI. .env.local still works as the fallback:
 *   OLLAMA_HOST  default http://localhost:11434
 *   AI_MODEL     used when Settings says "Automatic"; else the best installed model, Qwen 4 first
 *   AI_THINK     "true" turns "think first" on until it's changed in Settings
 */

export const OLLAMA_HOST = (process.env.OLLAMA_HOST || "http://localhost:11434").replace(/\/$/, "");

// Best first, when AI_MODEL isn't set. Same order the name generator uses.
const PREFERRED = [
  /^qwen4/,
  /^qwen3\.5:35b/,
  /^qwen3\.8/,
  /^gemma3:27b/,
  /^qwen3\.5/,
  /^qwen3/,
  /^gemma/,
  /^llama/,
];

export interface AiStatus {
  available: boolean;
  host: string;
  /** The model that will answer, if any. */
  model: string | null;
  installed: string[];
  /** What's wrong and how to fix it, when not available. */
  problem?: string;
  /** Settings > Ask AI, with AI_THINK applied when never saved. */
  settings: AiSettings;
  /** The model "Automatic" would pick. */
  automatic: string | null;
}

/** The Settings page's choices; AI_THINK counts until think mode is saved there. */
export async function aiSettings(): Promise<AiSettings> {
  const s = (await loadSettings()).ai;
  return s.think || process.env.AI_THINK !== "true" ? s : { ...s, think: true };
}

async function installedModels(): Promise<string[] | null> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const { models } = (await res.json()) as { models: { name: string; remote_host?: string }[] };
    return models
      .filter((m) => !m.remote_host && !m.name.endsWith(":cloud")) // local only: cloud models aren't free
      .map((m) => m.name)
      .filter((n) => !/embed|tts|llava/i.test(n));
  } catch {
    return null;
  }
}

export async function aiStatus(): Promise<AiStatus> {
  const [installed, settings] = await Promise.all([installedModels(), aiSettings()]);
  const base = { host: OLLAMA_HOST, settings };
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
  function: { name: string; arguments: Record<string, unknown> };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** On an assistant message: the lookups it asked for. */
  tool_calls?: ToolCall[];
  /** On a tool message: which lookup this is the result of. */
  tool_name?: string;
}

/** A tool as Ollama wants it described. */
export interface ToolDefinition {
  type: "function";
  function: { name: string; description: string; parameters: object };
}

/** The model can't use tools (Ollama says so): the caller falls back to a JSON plan. */
export class NoToolSupportError extends Error {}

/** Context window for answers that may include lookups. */
export const ANSWER_CONTEXT = 32768;

/**
 * One reply from the model, streamed: text as it's written, then any lookups
 * it asked for. Thinking (when on) is dropped.
 */
export async function* chatRound(opts: {
  model: string;
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  temperature?: number;
  signal?: AbortSignal;
  think?: boolean;
  maxTokens?: number;
}): AsyncGenerator<{ text: string } | { calls: ToolCall[] }> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    signal: opts.signal,
    body: JSON.stringify({
      model: opts.model,
      stream: true,
      think: opts.think ?? false,
      keep_alive: "15m",
      options: {
        temperature: opts.temperature ?? 0.3,
        num_ctx: ANSWER_CONTEXT,
        num_predict: opts.maxTokens ?? ANSWER_LENGTHS.normal.maxTokens,
      },
      messages: opts.messages,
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
  const piece = (line: string): string => {
    if (!line.trim()) return "";
    const d = JSON.parse(line) as {
      message?: { content?: string; tool_calls?: ToolCall[] };
      error?: string;
    };
    if (d.error) throw new Error(`Ollama error: ${d.error.slice(0, 300)}`);
    if (d.message?.tool_calls?.length) calls.push(...d.message.tool_calls);
    return d.message?.content ?? "";
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const text = piece(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      if (text) yield { text };
    }
  }
  const rest = piece(buf);
  if (rest) yield { text: rest };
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
      keep_alive: "15m",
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
    err instanceof TypeError ||
    (err instanceof Error && /fetch failed|ECONNREFUSED/.test(err.message))
  )
    return `Couldn't reach Ollama at ${OLLAMA_HOST}. Open the Ollama app (or run \`ollama serve\`) and try again.`;
  if (err instanceof Error && err.name === "TimeoutError")
    return "The model took too long. The first question after a while loads the model into memory, which can take a minute; try again.";
  return err instanceof Error ? err.message : String(err);
}
