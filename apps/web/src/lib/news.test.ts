import { describe, expect, it } from "vitest";
import { citationParts, newsAroundTrades, type NewsView } from "./news";

describe("citationParts", () => {
  it("splits text and citations, mapping N# to item ids", () => {
    expect(citationParts("Sales rose [N1]. Costs too [N2, N3].", ["a", "b"])).toEqual([
      { text: "Sales rose" },
      { n: 1, id: "a" },
      { text: ". Costs too" },
      { n: 2, id: "b" },
      { n: 3, id: null },
      { text: "." },
    ]);
  });
  it("leaves plain text alone", () => {
    expect(citationParts("Nothing cited.", [])).toEqual([{ text: "Nothing cited." }]);
  });
});

const view = (id: string, publishedAt: string): NewsView => ({
  id,
  kind: "article",
  symbols: ["SND"],
  publishedAt,
  headline: id,
  url: "u",
  outlet: "o",
  teaser: null,
  plain: null,
  formLabel: null,
  insiderLines: [],
  insiderBuy: false,
  reaction: null,
  ai: null,
  aiError: null,
});

describe("newsAroundTrades", () => {
  it("picks news from the six weeks before each trade, once per trade", () => {
    const t = {
      tradeDate: "2026-08-20",
      disclosedDate: "2026-09-10",
      memberName: "Jane Doe",
      memberKey: "jd",
      type: "buy",
      amountText: "$1,001 - $15,000",
    };
    const out = newsAroundTrades(
      [t, t, { ...t, type: "exchange" }],
      [
        view("after", "2026-09-20T12:00:00Z"),
        view("before", "2026-08-01T12:00:00Z"),
        view("tooEarly", "2026-06-01T12:00:00Z"),
      ],
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.items.map((i) => i.id)).toEqual(["before"]);
  });
});
