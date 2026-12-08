import { adjustBars, buyCheck, type RawBar } from "@strategy-lab/engine";
import { describe, expect, it } from "vitest";
import type { PortfolioFit } from "./buy-check";
import { fitNotes, summaryNotes } from "./buy-check-notes";

function series(symbol: string, n: number, price: (i: number) => number) {
  const out: RawBar[] = [];
  const d = new Date(Date.UTC(2016, 0, 4));
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) {
      const p = price(out.length);
      out.push({ date: d.toISOString().slice(0, 10), o: p, h: p, l: p, c: p, v: 1 });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return adjustBars(symbol, out, []);
}

const fit = (over: Partial<PortfolioFit>): PortfolioFit => ({
  hasHoldings: true,
  hasAwards: false,
  invested: 10000,
  cash: 0,
  existing: null,
  awardShares: 0,
  awardValue: null,
  afterShare: 0.2,
  total: 12000,
  exposures: [],
  related: [],
  isFund: false,
  ...over,
});

describe("buy-check notes", () => {
  it("warns about a short history and never says buy or sell", () => {
    const notes = summaryNotes(buyCheck(series("NEW", 120, (i) => 10 + i))!);
    expect(notes[0]!.tone).toBe("heads-up");
    expect(notes[0]!.text).toMatch(/months of price history/);
    for (const n of notes) expect(n.text).not.toMatch(/\b(buy it|sell it|you should)\b/i);
  });

  it("flags a big share of what you own and award concentration", () => {
    const notes = fitNotes(
      "ACME",
      fit({
        hasAwards: true,
        awardShares: 100,
        exposures: [{ symbol: "ACME", owned: 0, unvested: 50000, buying: 2000, share: 0.6 }],
        related: [{ symbol: "VTI", correlation: 0.8, why: "own" }],
      }),
    );
    const text = notes.map((n) => n.text).join(" ");
    expect(text).toMatch(/ACME would be 20% of what you own/);
    expect(text).toMatch(/unvested ACME stock awards/);
    expect(text).toMatch(/60% of everything/);
    expect(text).toMatch(/moved closely with VTI/);
  });

  it("says nothing about fit when nothing is owned", () => {
    expect(fitNotes("KO", fit({ hasHoldings: false }))).toEqual([]);
  });
});
