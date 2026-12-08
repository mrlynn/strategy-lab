/**
 * Plain-English takeaways for the "Thinking of buying?" page. Pure, so they're
 * easy to test. They describe what the numbers say; none of them says buy or don't.
 */
import type { BuyCheck } from "@strategy-lab/engine";
import type { PortfolioFit } from "./buy-check";
import { pct, signedPct } from "./format";

export interface Note {
  /** "heads-up" marks something worth a second look; "fact" is neutral context. */
  tone: "fact" | "heads-up";
  text: string;
}

const times = (x: number) => (x >= 1.95 ? `${x.toFixed(0)}×` : `${x.toFixed(1)}×`);

export function summaryNotes(b: BuyCheck): Note[] {
  const s = b.situation;
  const out: Note[] = [];
  const years = b.days / 252;

  if (years < 2)
    out.push({
      tone: "heads-up",
      text: `There's only ${years < 1 ? `${Math.round(b.days / 21)} months` : "about a year"} of price history, so most of the history checks below can't run. A new stock has no track record to lean on.`,
    });

  if (s.fromHigh1y != null) {
    if (s.fromHigh1y > -0.02)
      out.push({ tone: "fact", text: "The price is at or near its best close of the past year." });
    else if (s.fromHigh1y <= -0.2)
      out.push({
        tone: "heads-up",
        text: `The price is ${pct(-s.fromHigh1y, 0)} below its best close of the past year. That could be a bargain or the start of a longer fall; the history below shows how earlier slides went.`,
      });
    else
      out.push({
        tone: "fact",
        text: `The price is ${pct(-s.fromHigh1y, 0)} below its best close of the past year.`,
      });
  }

  if (s.vs200Rank != null && s.vs200 != null) {
    if (s.vs200Rank >= 0.9)
      out.push({
        tone: "heads-up",
        text: `It's ${pct(s.vs200, 0)} above its 200-day average, higher than on ${pct(s.vs200Rank, 0)} of past days. It has run up fast; big run-ups can keep going or give some back.`,
      });
    else if (s.vs200Rank <= 0.1)
      out.push({
        tone: "heads-up",
        text: `It's ${pct(-s.vs200, 0)} below its 200-day average, lower than on ${pct(1 - s.vs200Rank, 0)} of past days. It is in an unusually deep slump for this stock.`,
      });
    else
      out.push({
        tone: "fact",
        text: `It's ${s.vs200 >= 0 ? `${pct(s.vs200, 0)} above` : `${pct(-s.vs200, 0)} below`} its 200-day average, which is ordinary for this stock.`,
      });
  }

  if (s.change.m3 != null && s.m3Rank != null && s.m3Rank >= 0.9)
    out.push({
      tone: "heads-up",
      text: `The last 3 months (${signedPct(s.change.m3, 0)}) were better than 9 in 10 earlier 3-month stretches.`,
    });
  else if (s.change.m3 != null && s.m3Rank != null && s.m3Rank <= 0.1)
    out.push({
      tone: "heads-up",
      text: `The last 3 months (${signedPct(s.change.m3, 0)}) were worse than 9 in 10 earlier 3-month stretches.`,
    });

  if (s.vol1y != null && s.spyVol1y != null && s.spyVol1y > 0) {
    const r = s.vol1y / s.spyVol1y;
    if (r >= 1.4)
      out.push({
        tone: "heads-up",
        text: `It swings about ${times(r)} as much as the S&P 500, so expect a bumpier ride and deeper drops than an index fund.`,
      });
    else if (r <= 0.8)
      out.push({ tone: "fact", text: "It has been calmer than the S&P 500 over the past year." });
  }

  const sim = b.similar;
  if (sim && sim.after.y1.count >= 5 && sim.after.y1.median != null) {
    const any = sim.anyDay.y1.median;
    out.push({
      tone: sim.after.y1.count < 10 ? "heads-up" : "fact",
      text: `After ${sim.after.y1.count} earlier days that looked like today, the year that followed ended higher ${Math.round((sim.after.y1.upShare ?? 0) * sim.after.y1.count)} times; the middle result was ${signedPct(sim.after.y1.median, 0)}${any != null ? ` (from any day: ${signedPct(any, 0)})` : ""}.${sim.after.y1.count < 10 ? " That's very few cases." : ""}`,
    });
  }

  if (b.versus?.beatShare != null)
    out.push({
      tone: "fact",
      text: `Holding it for a year beat holding the S&P 500 in ${pct(b.versus.beatShare, 0)} of the one-year stretches since ${b.versus.from.slice(0, 4)}.`,
    });

  return out;
}

export function fitNotes(symbol: string, f: PortfolioFit): Note[] {
  const out: Note[] = [];
  if (f.isFund)
    out.push({
      tone: "fact",
      text: `${symbol} is a fund that holds many companies, so one company's bad news matters less than with a single stock.`,
    });
  if (!f.hasHoldings && !f.hasAwards) return out;
  if (f.afterShare != null && f.hasHoldings) {
    const already = f.existing ? ` (adding to the ${symbol} you already have)` : "";
    out.push({
      tone: f.afterShare >= 0.1 && !f.isFund ? "heads-up" : "fact",
      text: `After this buy${already}, ${symbol} would be ${pct(f.afterShare, 0)} of what you own.`,
    });
  }
  if (f.awardShares > 0)
    out.push({
      tone: "heads-up",
      text: `You already have unvested ${symbol} stock awards, so this would add to money that depends on one company.`,
    });
  const top = f.exposures[0];
  if (top && top.share >= 0.25)
    out.push({
      tone: "heads-up",
      text: `Counting unvested stock awards, ${top.symbol} would be ${pct(top.share, 0)} of everything you own or are due to get${top.symbol === symbol ? "" : ", your biggest single-company bet"}.`,
    });
  const close = f.related.filter((r) => r.correlation >= 0.7);
  if (close.length)
    out.push({
      tone: "heads-up",
      text: `Over the past year it moved closely with ${close.map((r) => r.symbol).join(", ")}, which you ${close.some((r) => r.why !== "own") ? "own or have awards in" : "already own"}. On bad days they'd likely fall together.`,
    });
  return out;
}
