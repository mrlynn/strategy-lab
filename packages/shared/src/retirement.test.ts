import { describe, expect, it } from "vitest";
import {
  explainSegment,
  indexStandIn,
  layoutLines,
  maskAccountNumber,
  mergeDrafts,
  parseMoney,
  parseSegmentName,
  readStatementText,
  segmentRate,
  segmentScenarios,
  unseenNumbers,
  type Segment,
} from "./retirement";

// A made-up statement in the shape of an Equitable Structured Capital
// Strategies quarterly review, as `pdftotext -layout` (or layoutLines) prints
// it. Every name and number here is invented.
const FAKE_STATEMENT = `
                                                                                      Quarterly Account Review
                                                                                              Statement Period:
                                                                                April 01, 2026- June 30, 2026
P.O. BOX 0000, ANYTOWN, ZZ 00000          Equitable Financial Life Insurance Company

                                                                  Contract Number: 900 123 456
                                                                  Contract Type: Structured Capital Strategies
                                                                                 PLUS® 21
                                                                                 (Roth IRA)
                                                                  Contract Date: March 02, 2026
          Pat Example                                             Contract Owner: Pat Example

  Your Account at a Glance
                                                     Quarter                Year-To-Date             Since Purchase
  Account Activity Summary                  04/01/2026-06/30/2026    01/01/2026-06/30/2026    03/02/2026-06/30/2026
  Contributions                                       $0.00                $50,000.00               $50,000.00
  Net Change in Value                               $812.40                  $1,250.10                $1,250.10
  Current Total Account Value                    $51,250.10                 $51,250.10               $51,250.10

  Your Cash Value
  Cash Value                                     $47,100.00

 Your Account Summary as of June 30, 2026:
Structured Investment Option: Segment Interim Value
S&P 500 Standard 6 Year -10% Buffer                          $30,750.06
March 05, 2032
Russell 2000 Dual Step Up 1 Yr -10% Buff                     $20,500.04
March 05, 2027
Total:                                                       $51,250.10
Total Annuity Account Value:                                 $51,250.10

 Your Segment Maturity Notice and Current List of All Active Segments:
Structured                Segment            Performance          Value as of            Maturity
Investment Option:       Investment           Cap Rate*           06/30/2026           Instructions

S&P 500 Standard 6       $30,000.00            250.00%            $30,750.06             Rollover to
Year -10% Buffer March                                                                     same
05, 2032                                                                                   Segment

Russell 2000 Dual Step Up  $20,000.00           9.50%             $20,500.04             Rollover to
1 Yr -10% Buff March 05,                                                                   same
2027                                                                                       Segment
Total Segment Interim Value                                       $51,250.10

    Structured Investment Option:                                  Index Value       Segment Start Date
    S&P 500 Standard 6 Year -10% Buffer March 05, 2032               6,100.25         Mar 05, 2026
    Russell 2000 Dual Step Up 1 Yr -10% Buff March 05, 2027          2,400.50         Mar 05, 2026
`;

describe("readStatementText", () => {
  const r = readStatementText(FAKE_STATEMENT);

  it("reads the account facts", () => {
    expect(r.layout).toBe("equitable-scs");
    expect(r.draft.provider).toBe("Equitable");
    expect(r.draft.accountType).toBe("roth-ira");
    expect(r.draft.product).toBe("Structured Capital Strategies PLUS 21");
    expect(r.draft.isAnnuity).toBe(true);
    expect(r.draft.numberMasked).toBe("••3456");
    expect(r.draft.periodStart).toBe("2026-04-01");
    expect(r.draft.asOf).toBe("2026-06-30");
    expect(r.draft.value).toBe(51250.1);
    expect(r.draft.cashValue).toBe(47100);
    expect(r.draft.contributionsPeriod).toBe(0);
    expect(r.draft.contributionsTotal).toBe(50000);
  });

  it("reads each segment with its cap, money in and starting index level", () => {
    expect(r.draft.positions).toHaveLength(2);
    const [sp, rut] = r.draft.positions;
    expect(sp!.name).toBe("S&P 500 Standard 6 Year -10% Buffer March 05, 2032");
    expect(sp!.value).toBe(30750.06);
    expect(sp!.segment).toEqual({
      index: "S&P 500",
      type: "standard",
      years: 6,
      buffer: 0.1,
      maturity: "2032-03-05",
      cap: 2.5,
      startDate: "2026-03-05",
      startIndexValue: 6100.25,
      invested: 30000,
    });
    expect(rut!.segment?.type).toBe("dual-step-up");
    expect(rut!.segment?.cap).toBe(0.095);
    expect(rut!.segment?.invested).toBe(20000);
    expect(rut!.segment?.startIndexValue).toBe(2400.5);
  });

  it("never keeps the full contract number or the owner's name", () => {
    expect(JSON.stringify(r.draft)).not.toMatch(/900 ?123|Pat Example/);
  });

  it("reads a plain 401(k) summary without segments", () => {
    const t = `Fidelity Investments
Retirement Savings Statement   01/01/2026 - 03/31/2026
Plan Name: Acme Corp 401(k) Plan
Account Number: XXX-XX-1234
Beginning Balance        $10,000.00
Ending Balance           $12,345.67`;
    const x = readStatementText(t);
    expect(x.draft.provider).toBe("Fidelity");
    expect(x.draft.accountType).toBe("401k");
    expect(x.draft.value).toBe(12345.67);
    expect(x.draft.asOf).toBe("2026-03-31");
    expect(x.draft.numberMasked).toBe("••1234");
    expect(x.draft.positions).toEqual([]);
    expect(x.layout).toBeNull();
  });
});

describe("parseSegmentName", () => {
  it("handles short and long spellings", () => {
    expect(parseSegmentName("NASDAQ 100 Step Up 1 Year -10% Buffer July 08, 2027")).toMatchObject({
      index: "NASDAQ 100",
      type: "step-up",
      years: 1,
      buffer: 0.1,
      maturity: "2027-07-08",
    });
    expect(parseSegmentName("S&P 500 6yr -20% May 18, 2022")).toMatchObject({
      index: "S&P 500",
      type: "standard",
      years: 6,
      buffer: 0.2,
      maturity: "2022-05-18",
    });
    expect(parseSegmentName("MSCI EAFE Dual Direction 3 Yr -15% Buffer")).toMatchObject({
      type: "dual-direction",
      buffer: 0.15,
      maturity: null,
    });
    expect(parseSegmentName("Vanguard 500 Index Fund")).toBeNull();
  });
});

describe("segmentRate", () => {
  const seg = (type: Segment["type"], cap: number | null = 0.12) => ({ type, buffer: 0.1, cap });

  it("standard: gain up to the cap, buffer absorbs small losses", () => {
    expect(segmentRate(seg("standard"), 0.05)).toBeCloseTo(0.05);
    expect(segmentRate(seg("standard"), 0.3)).toBeCloseTo(0.12);
    expect(segmentRate(seg("standard"), -0.08)).toBe(0);
    expect(segmentRate(seg("standard"), -0.25)).toBeCloseTo(-0.15);
  });

  it("step up: the full cap for any non-negative move", () => {
    expect(segmentRate(seg("step-up"), 0)).toBeCloseTo(0.12);
    expect(segmentRate(seg("step-up"), 0.01)).toBeCloseTo(0.12);
    expect(segmentRate(seg("step-up"), -0.05)).toBe(0);
    expect(segmentRate(seg("step-up"), -0.2)).toBeCloseTo(-0.1);
    expect(segmentRate(seg("step-up", null), 0.05)).toBeNull();
  });

  it("dual direction: a small loss becomes a gain", () => {
    expect(segmentRate(seg("dual-direction"), -0.07)).toBeCloseTo(0.07);
    expect(segmentRate(seg("dual-direction"), -0.1)).toBeCloseTo(0.1);
    expect(segmentRate(seg("dual-direction"), -0.15)).toBeCloseTo(-0.05);
    expect(segmentRate(seg("dual-direction"), 0.4)).toBeCloseTo(0.12);
  });

  it("dual step up: the cap down to the buffer", () => {
    expect(segmentRate(seg("dual-step-up"), -0.1)).toBeCloseTo(0.12);
    expect(segmentRate(seg("dual-step-up"), 0.5)).toBeCloseTo(0.12);
    expect(segmentRate(seg("dual-step-up"), -0.15)).toBeCloseTo(-0.05);
  });

  it("scenarios give dollars when the money in is known", () => {
    const s: Segment = {
      index: "S&P 500",
      type: "standard",
      years: 1,
      buffer: 0.1,
      cap: 0.12,
      maturity: null,
      startDate: null,
      startIndexValue: null,
      invested: 10_000,
    };
    const rows = segmentScenarios(s, [-0.3, 0.05]);
    expect(rows[0]!.dollars).toBeCloseTo(8000);
    expect(rows[1]!.dollars).toBeCloseTo(10500);
    expect(explainSegment(s).join(" ")).toMatch(/no more than 12% in total/);
    expect(explainSegment(s).join(" ")).toMatch(/absorbs the first 10%/);
  });
});

describe("helpers", () => {
  it("parses money and masks numbers", () => {
    expect(parseMoney("($320.15)")).toBe(-320.15);
    expect(parseMoney("$1,234.50")).toBe(1234.5);
    expect(maskAccountNumber("XXX-XX-9876")).toBe("••9876");
    expect(maskAccountNumber("12")).toBeNull();
  });

  it("finds an ETF that tracks each index", () => {
    expect(indexStandIn("S&P 500")).toBe("SPY");
    expect(indexStandIn("NASDAQ 100")).toBe("QQQ");
    expect(indexStandIn("Russell 2000")).toBe("IWM");
    expect(indexStandIn("EURO STOXX 50")).toBe("FEZ");
    expect(indexStandIn("Gold")).toBeNull();
  });

  it("flags numbers that aren't in the statement", () => {
    const r = readStatementText(FAKE_STATEMENT);
    expect(unseenNumbers(r.draft, FAKE_STATEMENT)).toEqual([]);
    const made = { ...r.draft, value: 99_999.99 };
    expect(unseenNumbers(made, FAKE_STATEMENT)).toEqual(["value"]);
  });

  it("lets the reader's findings win over the AI's", () => {
    const r = readStatementText(FAKE_STATEMENT);
    const m = mergeDrafts(r, { value: 1, provider: "Other", positions: [] });
    expect(m.value).toBe(51250.1);
    expect(m.provider).toBe("Equitable");
    expect(m.positions).toHaveLength(2);
    const empty = readStatementText("nothing useful here");
    expect(mergeDrafts(empty, { value: 5000, accountType: "401k" })).toMatchObject({
      value: 5000,
      accountType: "401k",
    });
  });

  it("lays out PDF text pieces into columns", () => {
    const text = layoutLines([
      [
        { str: "Total", x: 10, y: 700, width: 20, fontSize: 10 },
        { str: "$1,000.00", x: 200, y: 700.5, width: 40, fontSize: 10 },
        { str: "Next line", x: 10, y: 688, width: 40, fontSize: 10 },
      ],
    ]);
    const [a, b] = text.split("\n");
    expect(a).toMatch(/^\s*Total\s{3,}\$1,000\.00$/);
    expect(b!.trim()).toBe("Next line");
  });
});
