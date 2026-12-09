import { describe, expect, it } from "vitest";
import { answerBlocks } from "./answer-blocks";
import { compareChart, donutSlices, equityChart, thinIndexes, underwaterValues } from "./charts";
import { Sheet } from "./sheet";

describe("chart data", () => {
  it("thins long series but keeps the last point", () => {
    expect(thinIndexes(5)).toEqual([0, 1, 2, 3, 4]);
    const idx = thinIndexes(1001, 400);
    expect(idx.length).toBeLessThanOrEqual(401);
    expect(idx[0]).toBe(0);
    expect(idx.at(-1)).toBe(1000);
  });

  it("measures how far below the running high each day is", () => {
    expect(underwaterValues([10, 12, 9, 12, 15])).toEqual([0, 0, -0.25, 0, 0]);
  });

  it("rebases comparison lines to 0 at their first value", () => {
    const d = compareChart(
      "t",
      ["a", "b"],
      [
        { label: "X", values: [null, 50] },
        { label: "Y", values: [10, 12] },
      ],
    );
    expect(d.kind).toBe("lines");
    if (d.kind !== "lines") return;
    expect(d.series[0]!.values).toEqual([null, 0]);
    expect(d.series[1]!.values).toEqual([0, 0.2]);
    expect(d.unit).toBe("percent");
  });

  it("shades the later test period on equity charts", () => {
    const d = equityChart(
      "t",
      [{ date: "2024-01-02", equity: 100, benchmark: 100 }],
      "SPY",
      "2024-01-02",
    );
    expect(d).toMatchObject({ kind: "lines", shadeFrom: "2024-01-02", unit: "money" });
  });

  it("folds small holdings into Other", () => {
    const s = donutSlices(
      Array.from({ length: 10 }, (_, i) => ({ label: `S${i}`, value: 10 - i })),
      4,
    );
    expect(s.map((x) => x.label)).toEqual(["S0", "S1", "S2", "Other"]);
    expect(s[3]!.value).toBe(7 + 6 + 5 + 4 + 3 + 2 + 1);
  });

  it("numbers charts after earlier ones in the conversation", () => {
    const sheet = new Sheet([], 4);
    expect(sheet.chart({ kind: "donut", title: "t", unit: "money", slices: [] })).toBe("D5");
    expect(sheet.datasets[0]!.id).toBe("D5");
  });

  it("places [chart D3] blocks after the text they follow", () => {
    expect(answerBlocks("Takeaway [F1].\n[chart D3]\nMore text [chart d4]\n- a")).toEqual([
      { kind: "p", lines: ["Takeaway [F1]."] },
      { kind: "chart", id: "D3" },
      { kind: "p", lines: ["More text"] },
      { kind: "chart", id: "D4" },
      { kind: "ul", lines: ["a"] },
    ]);
  });
});
