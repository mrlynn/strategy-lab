import "server-only";
import {
  RETIREMENT_ACCOUNT_TYPE_KEYS,
  maskAccountNumber,
  type PositionKind,
  type RetirementPosition,
  type StatementDraft,
} from "@strategy-lab/shared";
import { z } from "zod";
import { chatJson } from "./ollama";

/**
 * Asks the local model (Ollama, on this computer) to read a retirement statement.
 * Never sent to a cloud model, whatever Settings > Ask AI says: statements
 * hold names, addresses and balances.
 */

const MAX_CHARS = 24_000;

export const statementJsonSchema = {
  type: "object",
  properties: {
    provider: { type: ["string", "null"], description: "Company that sent the statement" },
    accountType: { type: "string", enum: RETIREMENT_ACCOUNT_TYPE_KEYS },
    product: { type: ["string", "null"], description: "Product or plan name, without IRA type" },
    isAnnuity: { type: "boolean" },
    accountNumberLast4: { type: ["string", "null"] },
    periodStart: { type: ["string", "null"], description: "YYYY-MM-DD" },
    asOf: { type: ["string", "null"], description: "Statement end date, YYYY-MM-DD" },
    totalValue: { type: ["number", "null"] },
    cashValue: { type: ["number", "null"], description: "Cash or surrender value" },
    contributionsTotal: { type: ["number", "null"], description: "All contributions ever" },
    contributionsThisPeriod: { type: ["number", "null"] },
    holdings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          kind: { type: "string", enum: ["segment", "fund", "cash", "other"] },
          value: { type: "number" },
          ticker: { type: ["string", "null"] },
          shares: { type: ["number", "null"] },
        },
        required: ["name", "kind", "value", "ticker", "shares"],
      },
    },
  },
  required: [
    "provider",
    "accountType",
    "product",
    "isAnnuity",
    "accountNumberLast4",
    "periodStart",
    "asOf",
    "totalValue",
    "cashValue",
    "contributionsTotal",
    "contributionsThisPeriod",
    "holdings",
  ],
} as const;

const dateOrNull = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .catch(null);
const num = z.number().finite().nullable().catch(null);

const answerSchema = z.object({
  provider: z.string().max(80).nullable().catch(null),
  accountType: z.enum(RETIREMENT_ACCOUNT_TYPE_KEYS as [string, ...string[]]).catch("other"),
  product: z.string().max(120).nullable().catch(null),
  isAnnuity: z.boolean().catch(false),
  accountNumberLast4: z.string().max(40).nullable().catch(null),
  periodStart: dateOrNull,
  asOf: dateOrNull,
  totalValue: num,
  cashValue: num,
  contributionsTotal: num,
  contributionsThisPeriod: num,
  holdings: z
    .array(
      z.object({
        name: z.string().max(160),
        kind: z.enum(["segment", "fund", "cash", "other"]).catch("other"),
        value: z.number().finite(),
        ticker: z
          .string()
          .regex(/^[A-Z][A-Z0-9.]{0,5}$/)
          .nullable()
          .catch(null),
        shares: num,
      }),
    )
    .max(80)
    .catch([]),
});

const SYSTEM = `You read retirement account statements (IRA, 401(k), 403(b), annuity) and copy facts out of them.
Rules:
- Copy numbers exactly as printed. Never calculate, round or guess. Use null when a value isn't printed.
- totalValue is the account's total value at the END of the statement period.
- cashValue is the cash or surrender value, if printed.
- holdings: each fund, investment option or annuity segment with its value at the end of the period. Use kind "segment" for index-linked annuity segments, "fund" for mutual funds and ETFs, "cash" for money market or cash. Give a ticker only if one is printed next to it.
- Never include the owner's name, address or the full account number. accountNumberLast4 is only the last 4 digits.
- Dates as YYYY-MM-DD.`;

/** The local model's reading, shaped like a draft; null fields are left for the person. */
export async function readStatementWithAi(
  model: string,
  text: string,
  signal?: AbortSignal,
): Promise<Partial<StatementDraft>> {
  const clipped = text.replace(/[ \t]{4,}/g, "   ").slice(0, MAX_CHARS);
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chatJson({
      model,
      system: SYSTEM,
      user: `Statement text:\n"""\n${clipped}\n"""`,
      schema: statementJsonSchema,
      temperature: 0,
      numCtx: 16384,
      signal,
    });
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      lastErr = "The model's answer wasn't valid JSON.";
      continue;
    }
    const r = answerSchema.safeParse(json);
    if (!r.success) {
      lastErr = r.error.issues[0]?.message ?? "Unexpected answer.";
      continue;
    }
    const a = r.data;
    const positions: RetirementPosition[] = a.holdings.map((h) => ({
      name: h.name.trim(),
      kind: h.kind as PositionKind,
      value: h.value,
      symbol: h.ticker,
      shares: h.shares,
      segment: null,
    }));
    return {
      provider: a.provider,
      accountType: a.accountType as StatementDraft["accountType"],
      product: a.product,
      isAnnuity: a.isAnnuity,
      numberMasked: maskAccountNumber(a.accountNumberLast4),
      periodStart: a.periodStart,
      asOf: a.asOf,
      value: a.totalValue,
      cashValue: a.cashValue,
      contributionsTotal: a.contributionsTotal,
      contributionsPeriod: a.contributionsThisPeriod,
      positions,
    };
  }
  throw new Error(lastErr || "The local model couldn't read the statement.");
}
