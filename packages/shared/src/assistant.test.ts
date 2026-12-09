import { describe, expect, it } from "vitest";
import { citedFacts, unsupportedNumbers, type Fact } from "./assistant";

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
