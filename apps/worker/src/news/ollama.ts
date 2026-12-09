/**
 * The worker's line to the local language model (Ollama), for reading news
 * overnight. Same model as the web app's Ask AI: the Settings page's pick, else
 * AI_MODEL, else the best installed. OLLAMA_HOST says where Ollama runs.
 * Nothing leaves the machine.
 */

const HOST = () => (process.env.OLLAMA_HOST || "http://localhost:11434").replace(/\/$/, "");

// Best first, when AI_MODEL isn't set (same order as Ask AI).
const PREFERRED = [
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

/** The model to use, or null (with why) when Ollama isn't running or has none. */
export async function pickModel(
  fetchImpl: typeof fetch = fetch,
  /** The model chosen in Settings, which wins over AI_MODEL. */
  chosen?: string,
): Promise<{ model: string } | { model: null; problem: string }> {
  let names: string[];
  try {
    const res = await fetchImpl(`${HOST()}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { models } = (await res.json()) as { models: { name: string; remote_host?: string }[] };
    names = models
      .filter((m) => !m.remote_host && !m.name.endsWith(":cloud"))
      .map((m) => m.name)
      .filter((n) => !/embed|tts|llava/i.test(n));
  } catch {
    return { model: null, problem: `Ollama isn't running at ${HOST()}. Open the Ollama app.` };
  }
  const wanted = chosen?.trim() || process.env.AI_MODEL?.trim();
  if (wanted) {
    const hit = names.find((n) => n === wanted || n === `${wanted}:latest`);
    return hit
      ? { model: hit }
      : {
          model: null,
          problem: `${chosen ? "Settings pick" : "AI_MODEL is"} ${wanted}, but Ollama doesn't have it.`,
        };
  }
  const rank = (n: string) => {
    const i = PREFERRED.findIndex((re) => re.test(n));
    return i === -1 ? PREFERRED.length : i;
  };
  const best = [...names].sort((a, b) => rank(a) - rank(b))[0];
  return best ? { model: best } : { model: null, problem: "Ollama has no chat model installed." };
}

/** One answer constrained to a JSON Schema, parsed. */
export async function chatJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  schema: object;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  maxTokens?: number;
}): Promise<T> {
  const res = await (opts.fetchImpl ?? fetch)(`${HOST()}/api/chat`, {
    method: "POST",
    signal: opts.signal ?? AbortSignal.timeout(180_000),
    body: JSON.stringify({
      model: opts.model,
      stream: false,
      format: opts.schema,
      think: false,
      keep_alive: "15m",
      options: { temperature: 0.2, num_ctx: 12288, num_predict: opts.maxTokens ?? 1400 },
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: `${opts.user}\n\nRespond only with JSON matching the schema.` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { message?: { content?: string } };
  return JSON.parse(data.message?.content ?? "") as T;
}
