import { describe, expect, it } from "vitest";
import { checkDrawing, describeDrawing, fibPrices, lineValueAt } from "./drawings";

describe("checkDrawing", () => {
  it("accepts a level and a trend line, putting trend points in date order", () => {
    const level = checkDrawing({
      kind: "level",
      points: [{ date: "2026-01-05", price: 101.123456 }],
    });
    expect(level).toEqual({
      ok: true,
      drawing: {
        kind: "level",
        points: [{ date: "2026-01-05", price: 101.1235 }],
        color: "#0A84FF",
      },
    });
    const trend = checkDrawing({
      kind: "trend",
      points: [
        { date: "2026-03-01", price: 120 },
        { date: "2026-01-05", price: 100 },
      ],
      label: "  Uptrend floor  ",
      color: "#FF9F0A",
    });
    expect(trend.ok && trend.drawing.points[0]!.date).toBe("2026-01-05");
    expect(trend.ok && trend.drawing.extend).toBe(true);
    expect(trend.ok && trend.drawing.label).toBe("Uptrend floor");
  });

  it("refuses bad input", () => {
    expect(checkDrawing(null).ok).toBe(false);
    expect(checkDrawing({ kind: "circle", points: [] }).ok).toBe(false);
    expect(checkDrawing({ kind: "fib", points: [{ date: "2026-01-05", price: 1 }] }).ok).toBe(
      false,
    );
    expect(checkDrawing({ kind: "level", points: [{ date: "nope", price: 1 }] }).ok).toBe(false);
    expect(checkDrawing({ kind: "level", points: [{ date: "2026-01-05", price: -3 }] }).ok).toBe(
      false,
    );
  });
});

describe("fibPrices", () => {
  it("puts 0% at the end of the move and 100% at the start", () => {
    const f = fibPrices(100, 200);
    expect(f[0]).toEqual({ level: 0, price: 200 });
    expect(f.find((x) => x.level === 0.5)!.price).toBe(150);
    expect(f.find((x) => x.level === 0.618)!.price).toBeCloseTo(138.2);
    expect(f.at(-1)).toEqual({ level: 1, price: 100 });
  });
});

describe("lineValueAt", () => {
  it("extends a line in dollars, or in percent on a log scale", () => {
    expect(lineValueAt(0, 100, 10, 110, 20)).toBe(120);
    expect(lineValueAt(0, 100, 10, 110, 20, true)).toBeCloseTo(121);
    expect(lineValueAt(5, 100, 5, 120, 9)).toBe(120);
  });
});

describe("describeDrawing", () => {
  it("uses the label, or plain words", () => {
    expect(
      describeDrawing({
        id: "1",
        kind: "level",
        points: [{ date: "2026-01-05", price: 99.5 }],
        color: "#000000",
      }),
    ).toBe("Level at $99.50");
    expect(
      describeDrawing({
        id: "1",
        kind: "trend",
        label: "Floor",
        points: [
          { date: "2026-01-05", price: 1 },
          { date: "2026-01-06", price: 2 },
        ],
        color: "#000000",
      }),
    ).toBe("Floor");
  });
});
