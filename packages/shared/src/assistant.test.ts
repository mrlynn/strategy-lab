import { describe, expect, it } from "vitest";
import { citedFacts, sourceLinks, unsupportedNumbers, type Fact } from "./assistant";

const facts: Fact[] = [
  { id: "F1", label: "Last close", value: "$187.20" },
  { id: "F2", label: "Change over 1 year", value: "+12.4%" },
  { id: "F3", label: "RSI (14-day)", value: "28.6" },
];

describe("unsupportedNumbers", () => {
  it("accepts numbers that match facts, allowing for rounding", () => {
    expect(
      unsupportedNumbers(
        "It closed at $187.20 [F1], up about 12% in a year [F2]; RSI 29 [F3].",
        facts,
      ),
    ).toEqual([]);
  });

  it("flags made-up amounts and percents", () => {
    expect(unsupportedNumbers("It could reach $250 and gain 35%.", facts)).toEqual(["$250", "35%"]);
  });

  it("ignores small counts, day lengths, years, dates and fact ids", () => {
    expect(
      unsupportedNumbers(
        "The 50-day and 200-day averages, 3 signs, since 2021, on 2024-03-05 [F12].",
        facts,
      ),
    ).toEqual([]);
  });

  it("reads $2.1 million and $563K as the amounts they stand for", () => {
    const big: Fact[] = [
      { id: "F1", label: "Unvested awards", value: "worth about $2,118,400" },
      { id: "F2", label: "Next vest", value: "$562,900" },
    ];
    expect(unsupportedNumbers("About $2.1 million [F1]; $563K next [F2].", big)).toEqual([]);
    expect(unsupportedNumbers("About $3.4 million in total.", big)).toEqual(["$3.4 million"]);
  });

  it("doesn't read index names as amounts", () => {
    expect(unsupportedNumbers("Against the S&P 500 and the Nasdaq-100", facts)).toEqual([]);
  });

  it("allows numbers from the question", () => {
    expect(unsupportedNumbers("A 35% drop", facts, "what if it drops 35%?")).toEqual([]);
  });
});

describe("citedFacts", () => {
  it("lists each cited id once, in order", () => {
    expect(citedFacts("a [F2] b [F1] c [F2, F3]")).toEqual(["F2", "F1", "F3"]);
  });
});

describe("sourceLinks", () => {
  const f: Fact[] = [
    { id: "F1", label: "a", value: "1", source: "What I own", href: "/holdings" },
    { id: "F2", label: "b", value: "2", source: "What I own", href: "/holdings" },
    { id: "F3", label: "c", value: "3", source: "News", href: "https://www.reuters.com/x" },
    { id: "F4", label: "d", value: "4", source: "Backtests", href: "/runs/1" },
    { id: "F5", label: "e", value: "5", source: "Backtests", href: "/runs/2" },
    { id: "F6", label: "f", value: "6", source: "Prices" },
    { id: "F7", label: "g", value: "7", source: "Prices" },
  ];

  it("lists each page once, in citation order, naming outside articles by site", () => {
    expect(sourceLinks(f, ["F3", "F1", "F2", "F4", "F5", "F6", "F7", "F99"])).toEqual([
      { label: "News: reuters.com", href: "https://www.reuters.com/x", external: true },
      { label: "What I own", href: "/holdings" },
      { label: "Backtests", href: "/runs/1" },
      { label: "Backtests 2", href: "/runs/2" },
      { label: "Prices" },
    ]);
  });
});
