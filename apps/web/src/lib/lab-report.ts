import type { Costs, Execution } from "@strategy-lab/shared";

/**
 * The facts printed on a backtest's lab report and its seal. Pure, so the run
 * page and the shareable image say exactly the same thing, and so the claims
 * can be tested: the seal only states what the engine actually guarantees.
 */

/** "No. 0042": a run's number in the lab book, zero-padded like a specimen label. */
export const runLabel = (n: number): string => `No. ${String(n).padStart(4, "0")}`;

/** The first 8 characters of the rules' content hash: same rules, same fingerprint. */
export const fingerprint = (hash: string | null | undefined): string =>
  (hash ?? "").replace(/^sha256:/, "").slice(0, 8) || "—";

/** "$1 a trade + 5 bps slippage", or null when the run had no costs at all. */
export function describeCosts(costs: Costs | null | undefined): string | null {
  if (!costs) return null;
  const parts: string[] = [];
  const c = costs.commission ?? {};
  if (c.perTrade) parts.push(`$${trim(c.perTrade)} a trade`);
  if (c.perShare) parts.push(`$${trim(c.perShare)} a share`);
  if (c.percent) parts.push(`${trim(c.percent)}% commission`);
  if (costs.slippageBps) parts.push(`${trim(costs.slippageBps)} bps slippage`);
  return parts.length ? parts.join(" + ") : null;
}

const trim = (x: number) => String(Number(x.toFixed(4)));

export interface Check {
  key: "lookAhead" | "nextOpen" | "costs" | "split";
  /** Short label for the seal list: "No look-ahead". */
  label: string;
  /** One plain sentence on what was checked. */
  detail: string;
  /** False when this run doesn't meet it (shown unticked, never hidden). */
  ok: boolean;
}

export interface LabReportInput {
  status: string;
  engineVersion?: string | null;
  execution?: Execution | null;
  costs?: Costs | null;
  range: { start: string; end: string };
  outOfSampleStart?: string | null;
}

/**
 * What this run can honestly claim. "No look-ahead" is enforced by the engine
 * itself: a rule that reads a later bar, or a negative offset, stops the run
 * with an error, so any completed run passed it.
 */
export function labChecks(r: LabReportInput): Check[] {
  const complete = r.status === "complete";
  const costs = describeCosts(r.costs);
  const split = r.outOfSampleStart;
  const splitOk = !!split && split > r.range.start && split <= r.range.end;
  return [
    {
      key: "lookAhead",
      label: "No look-ahead",
      detail:
        "Every decision used only prices up to that day's close. The engine stops any rule that tries to read a later day.",
      ok: complete,
    },
    {
      key: "nextOpen",
      label: "Next-day-open fills",
      detail:
        "Orders decided at a close were filled at the next day's opening price, not the close that triggered them.",
      ok: complete && r.execution?.fillAt === "nextOpen",
    },
    {
      key: "costs",
      label: "Costs included",
      detail: costs
        ? `Every buy and sale paid ${costs}, with slippage always against you.`
        : "This run had no commission or slippage set, so results are a little better than real trading.",
      ok: complete && !!costs,
    },
    {
      key: "split",
      label: "Training / test split",
      detail: splitOk
        ? "The later part of the history was kept aside and judged separately, to catch rules that only fit the past."
        : "This run had no separate test period.",
      ok: complete && splitOk,
    },
  ];
}

/** The seal is stamped only when the run finished and nothing could peek ahead. */
export const sealed = (checks: Check[]): boolean =>
  checks.find((c) => c.key === "lookAhead")?.ok === true &&
  checks.find((c) => c.key === "nextOpen")?.ok === true;

/** The words that run around the seal's ring. Only what the engine guarantees. */
export const SEAL_RING = "VERIFIED · NO LOOK-AHEAD · NEXT-DAY-OPEN FILLS · STRATEGY LAB · ";
