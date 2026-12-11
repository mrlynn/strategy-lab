import type { Fact } from "@strategy-lab/shared";

/** Facts about the person's own money. Their amounts stay on the Mac when "hide amounts" is on. */
export const PRIVATE_SOURCES = new Set(["What I own", "Stock awards", "Retirement", "Buy check"]);

const MONEY = /[-+]?\$\s?[\d,]+(?:\.\d+)?(?:\s?[kKmMbB]\b)?/g;
const BIG_MONEY =
  /[-+]?\$\s?(?:\d{1,3}(?:,\d{3})+|\d{4,})(?:\.\d+)?(?:\s?[kKmMbB]\b)?|[-+]?\$\s?\d+(?:\.\d+)?\s?[kKmMbB]\b/g;
const SHARES = /\b[\d,]+(?:\.\d+)?(?=\s+(?:shares|units|RSUs)\b)/gi;
// Long digit runs look like account numbers; never send them.
const LONG_DIGITS = /\b\d{7,}\b/g;

/**
 * Builds the filter applied to everything sent to a cloud model. Always:
 * long digit runs (account-number-like) become "(hidden)". With hideAmounts:
 * on fact lines from the person's own money (What I own, Stock awards, Retirement, Buy
 * check) every dollar amount and share count becomes "(hidden)", so the
 * cloud sees percentages and gains but not how much is there; elsewhere
 * (earlier answers, questions) amounts of $1,000 or more are hidden too.
 * Stock prices and the rest pass through. `facts` is read at call time, so
 * facts added by later lookups are covered.
 */
export function cloudRedactor(facts: () => readonly Fact[], hideAmounts: boolean) {
  return (text: string): string => {
    const out = text.replace(LONG_DIGITS, "(hidden)");
    if (!hideAmounts) return out;
    const privateIds = new Set(
      facts()
        .filter((f) => f.source && PRIVATE_SOURCES.has(f.source))
        .map((f) => f.id),
    );
    return out
      .split("\n")
      .map((line) => {
        const id = /^\[(F\d+)\]/.exec(line)?.[1];
        if (id && privateIds.has(id))
          return line.replace(MONEY, "$(hidden)").replace(SHARES, "(hidden)");
        if (id) return line;
        return line.replace(BIG_MONEY, "$(hidden)");
      })
      .join("\n");
  };
}
