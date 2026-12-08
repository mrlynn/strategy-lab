import { dataCoverage, readyMyStockSymbols } from "@strategy-lab/db";
import {
  compileIdea,
  describeStrategy,
  resolveParameters,
  validateStrategy,
} from "@strategy-lab/engine";
import type { Idea } from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { COMPARE_FUNDS } from "@/lib/prices";
import { aiStatus, chatJson, describeAiError } from "@/lib/ai/ollama";
import { ideaJsonSchema, ideaSchema, ideaSystemPrompt } from "@/lib/ai/prompts";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  hunch: z.string().trim().min(3).max(2000),
  /** Tickers the person is looking at, used when the hunch names none. */
  symbols: z.array(z.string().max(6)).max(10).default([]),
});

export interface IdeaPreview {
  idea: Idea;
  /** The compiled rules, in plain English. */
  rules: string[];
  /** What the app set or changed. */
  notes: string[];
  /** Tickers without stored prices. */
  missing: string[];
  model: string;
}

/** Turns a hunch in plain words into rules, without running anything yet. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Describe the idea in a few words first." }, { status: 400 });
  const { hunch, symbols } = parsed.data;
  const status = await aiStatus();
  if (!status.available || !status.model)
    return NextResponse.json(
      { error: status.problem ?? "The local model isn't available." },
      { status: 503 },
    );

  const db = getDb();
  const known = [
    ...new Set([
      ...symbols.map((s) => s.toUpperCase()),
      ...(await readyMyStockSymbols(db)),
      ...COMPARE_FUNDS.map((f) => f.symbol),
    ]),
  ];
  const user = `${symbols.length ? `The person is looking at: ${symbols.join(", ")}.\n` : ""}Their hunch: """${hunch}"""`;
  let idea: Idea | null = null;
  let lastErr = "";
  // Local models occasionally return something that doesn't fit; one retry is usually enough.
  for (let attempt = 0; attempt < 2 && !idea; attempt++) {
    try {
      const raw = await chatJson({
        model: status.model,
        system: ideaSystemPrompt(known),
        user,
        schema: ideaJsonSchema,
        signal: req.signal,
      });
      const r = ideaSchema.safeParse(JSON.parse(raw));
      if (r.success) idea = r.data;
      else
        lastErr = r.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")
          .slice(0, 300);
    } catch (e) {
      lastErr = describeAiError(e);
      if (/reach Ollama/.test(lastErr)) break;
    }
  }
  if (idea?.cannotTest)
    return NextResponse.json(
      { error: `This one can't be tested with price rules. ${idea.cannotTest}` },
      { status: 422 },
    );
  if (!idea)
    return NextResponse.json(
      { error: `The model couldn't turn that into rules (${lastErr}). Try saying it more simply.` },
      { status: 422 },
    );

  try {
    const { spec, notes } = compileIdea(idea);
    const check = validateStrategy(spec);
    if (!check.ok)
      return NextResponse.json(
        { error: `The rules didn't check out: ${check.errors.map((e) => e.message).join("; ")}` },
        { status: 422 },
      );
    const syms = spec.universe.type === "symbols" ? spec.universe.symbols : [];
    const have = new Set((await dataCoverage(db, syms)).map((c) => c.symbol));
    const body: IdeaPreview = {
      idea: { ...idea, symbols: syms },
      rules: describeStrategy(spec, resolveParameters(spec)),
      notes,
      missing: syms.filter((s) => !have.has(s)),
      model: status.model,
    };
    return NextResponse.json(body);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 422 },
    );
  }
}
