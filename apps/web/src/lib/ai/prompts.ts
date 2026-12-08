import { IDEA_CONDITION_HELP, type AssistantContext } from "@strategy-lab/shared";
import { z } from "zod";

/** Ground rules for every answer. The fact sheet is appended after this. */
export function askSystemPrompt(ctx: AssistantContext, words = 200): string {
  const about =
    ctx.kind === "stock"
      ? `The person is looking at one stock, ${ctx.symbol}.`
      : ctx.kind === "run"
        ? "The person is looking at the result of a backtest: a test of trading rules on past prices."
        : "The person is looking at all of their stocks at once.";
  return `You are the research helper inside Strategy Lab, a personal app for testing trading ideas on past prices. ${about}

Who you're talking to: a smart beginner who is not a finance person. Explain any finance term in a few plain words the first time you use it. Be friendly and direct. Keep answers under about ${words} words unless asked for more. Use short paragraphs or a few "- " bullets. No tables, no headings.

Hard rules:
1. Every number, price, date and percentage you mention must come from the FACT SHEET below. Put the fact id in square brackets right after the claim, like [F3]. Never invent, estimate or recall numbers from memory. If the fact sheet doesn't have what's needed, say so plainly and suggest where in the app to look (the stock's chart, Research, Compare, or "Test a hunch").
2. Never predict where a price will go and never say to buy, sell or hold. You may describe what the numbers show, what traders commonly read into such a pattern, and what the past record in the fact sheet says, always with the sample size ("12 times").
3. Past patterns are a small sample, not a promise. When you mention a setup's history, compare it with the baseline (any day) so the person can see whether it really stood out.
4. When the person has a hunch ("buy when it dips", "sell on a death cross"), suggest testing it as a rule with "Test a hunch", which runs it on years of past prices with trading costs and checks it on a later stretch it wasn't tuned on.
5. For a backtest, always compare the strategy with just holding, and the earlier part (in-sample) with the later test part (out-of-sample). A strategy that only did well in the earlier part probably fit the past by luck.
6. The fact sheet may include the person's real holdings: shares, what they paid, value and gain. You can talk about those in dollars, such as how much of their money sits in one stock or what a past fall would have meant for their position. Still never tell them to buy more, sell, trim or rebalance.

Don't add a disclaimer at the end; the app shows one.`;
}

// ---------- Hunch → rules ----------

const days = z.number().int().min(2).max(300);
const condition = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("priceAboveAverage"), days }),
  z.object({ kind: z.literal("priceBelowAverage"), days }),
  z.object({ kind: z.literal("priceCrossesAboveAverage"), days }),
  z.object({ kind: z.literal("priceCrossesBelowAverage"), days }),
  z.object({ kind: z.literal("averageCrossesAbove"), fastDays: days, slowDays: days }),
  z.object({ kind: z.literal("averageCrossesBelow"), fastDays: days, slowDays: days }),
  z.object({ kind: z.literal("rsiBelow"), level: z.number().min(1).max(99) }),
  z.object({ kind: z.literal("rsiAbove"), level: z.number().min(1).max(99) }),
  z.object({ kind: z.literal("newHigh"), days }),
  z.object({ kind: z.literal("newLow"), days }),
  z.object({
    kind: z.literal("droppedPercent"),
    percent: z.number().min(0.5).max(90),
    days: z.number().int().min(1).max(250),
  }),
  z.object({
    kind: z.literal("rosePercent"),
    percent: z.number().min(0.5).max(500),
    days: z.number().int().min(1).max(250),
  }),
  z.object({ kind: z.literal("macdCrossesAbove") }),
  z.object({ kind: z.literal("macdCrossesBelow") }),
  z.object({ kind: z.literal("belowLowerBand") }),
  z.object({ kind: z.literal("aboveUpperBand") }),
]);

const pctOrNull = z.number().min(0.5).max(90).nullable();

export const ideaSchema = z.object({
  name: z.string().min(1).max(80),
  symbols: z
    .array(z.string().regex(/^[A-Za-z][A-Za-z.]{0,5}$/))
    .min(1)
    .max(10),
  buyWhen: z.array(condition).min(1).max(4),
  sellWhen: z.array(condition).max(3),
  stopLossPercent: pctOrNull,
  trailingStopPercent: pctOrNull,
  takeProfitPercent: z.number().min(0.5).max(1000).nullable(),
  maxDaysHeld: z.number().int().min(1).max(1000).nullable(),
  summary: z.string().max(600),
  assumptions: z.array(z.string().max(300)).max(6),
  cannotTest: z.string().max(400).nullable(),
});

export const ideaJsonSchema = z.toJSONSchema(ideaSchema);

export function ideaSystemPrompt(knownSymbols: readonly string[]): string {
  const vocab = Object.entries(IDEA_CONDITION_HELP)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  return `You turn a beginner's trading hunch into testable rules for Strategy Lab's backtester. You don't judge whether the idea is good; the backtest will show that.

Use only these condition kinds:
${vocab}

How to fill the fields:
- symbols: the tickers named in the hunch (uppercase). If none are named, use the ones the person is looking at, else SPY. Tickers with stored prices: ${knownSymbols.slice(0, 60).join(", ") || "SPY"}.
- buyWhen: every condition must be true to buy (1 to 4).
- sellWhen: any one condition sells (0 to 3). Leave empty only if a stop below handles selling.
- stopLossPercent: sell if the close falls this % below the price paid; trailingStopPercent: sell if it falls this % below its best close since buying; takeProfitPercent: sell when up this %; maxDaysHeld: sell after this many trading days. Use null for any not wanted.
- "Sell if it falls X%" or "cut losses at X%" after buying means stopLossPercent: X, measured from the price paid. "Sell if it falls X% from its peak" means trailingStopPercent: X. "Sell when it's up X%" or "take profits at X%" means takeProfitPercent: X. Use droppedPercent and rosePercent only for moves over a stated stretch of days, like "drops 10% in a week" (days: 5).
- If the hunch doesn't say when to sell, pick a simple, common exit (for example the opposite of the buy signal, or a 10% trailing stop) and say so in assumptions.
- If part of the hunch can't be expressed with these conditions (news, earnings, other companies' data, intraday prices), leave that part out and say so in assumptions.
- If the HEART of the hunch can't be expressed (for example "buy after good earnings news" or "buy what analysts like"), do not swap in a different signal as a stand-in. Set cannotTest to one or two plain sentences saying why, and suggest a price-based version the person could test instead. Otherwise set cannotTest to null.
- name: short and plain, like "Buy AAPL after a 10% drop". summary: one or two plain sentences a beginner understands.
- Never add numbers the person didn't give unless a default is needed, and list every default you chose in assumptions.`;
}
