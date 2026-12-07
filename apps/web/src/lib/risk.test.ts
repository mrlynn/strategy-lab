import { describe, expect, it } from "vitest";
import {
  annualVol,
  bigMoveShare,
  dailyMoves,
  relation,
  rollingVol,
  underwater,
  worstDays,
} from "./risk";

describe("risk helpers", () => {
  it("measures how far below the high each day is", () => {
    expect(underwater([100, 120, 90, null, 130])).toEqual([0, 0, -0.25, null, 0]);
    expect(underwater([100, 80, 120], 1)).toEqual([0, 0]);
  });

  it("computes daily moves with gaps", () => {
    expect(dailyMoves([100, 110, null, 99])).toEqual([null, expect.closeTo(0.1), null, null]);
  });

  it("annualises volatility and rolls it", () => {
    const moves = Array.from({ length: 100 }, (_, i) => (i % 2 ? 0.01 : -0.01));
    expect(annualVol(moves)).toBeCloseTo(0.01 * Math.sqrt(252) * Math.sqrt(100 / 99), 4);
    const r = rollingVol(moves, 20);
    expect(r[18]).toBeNull();
    expect(r[19]).not.toBeNull();
  });

  it("finds correlation and beta", () => {
    const b = Array.from({ length: 50 }, (_, i) => ((i * 7) % 11) / 100 - 0.05);
    const a = b.map((v) => 2 * v);
    const r = relation(a, b);
    expect(r.correlation).toBeCloseTo(1);
    expect(r.beta).toBeCloseTo(2);
    expect(
      relation(
        b.map((v) => -v),
        b,
      ).correlation,
    ).toBeCloseTo(-1);
  });

  it("lists the worst days and big-move share", () => {
    const dates = ["d0", "d1", "d2", "d3"];
    expect(worstDays(dates, [null, -0.05, 0.02, -0.1], 2)).toEqual([
      { date: "d3", move: -0.1 },
      { date: "d1", move: -0.05 },
    ]);
    expect(bigMoveShare([null, -0.05, 0.02, -0.1], 0.03)).toBeCloseTo(2 / 3);
  });
});
