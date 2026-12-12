import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  scan: vi.fn(),
  pulse: vi.fn(),
  earnings: vi.fn(),
  news: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@strategy-lab/db", () => ({ listNews: mock.news, loadEarnings: mock.earnings }));
vi.mock("./db", () => ({ getDb: () => ({}) }));
vi.mock("./live/scanner", () => ({ scan: mock.scan }));
vi.mock("./market-hub", () => ({ loadMarketPulse: mock.pulse }));
let loadMarketWatch: typeof import("./market-watch").loadMarketWatch;
let history: typeof import("./market-watch").watchHistory;
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  mock.scan.mockResolvedValue({ rows: [], asOf: Date.now(), day: "2026-12-11" });
  mock.pulse.mockResolvedValue({ tiles: [{ key: "vix" }, { key: "sp500" }, { key: "oil" }] });
  mock.earnings.mockResolvedValue({ items: [], updatedAt: new Date("2026-12-11") });
  mock.news.mockResolvedValue([
    {
      _id: "one",
      headline: "Stored news",
      url: "https://example.com",
      publishedAt: new Date("2026-12-11"),
      symbols: ["AAPL"],
    },
  ]);
  const watchModule = await import("./market-watch");
  loadMarketWatch = watchModule.loadMarketWatch;
  history = watchModule.watchHistory;
});
it("returns only stored macro context and requests selected plus benchmark news", async () => {
  const result = await loadMarketWatch("AAPL");
  expect(result.macro.map((t) => t.key)).toEqual(["vix", "oil"]);
  expect(result.headlines[0]).toMatchObject({
    id: "one",
    at: "2026-12-11T00:00:00.000Z",
    outlet: "Stored news",
  });
  expect(mock.news.mock.calls[0]![1]).toMatchObject({
    symbols: ["AAPL", "SPY", "QQQ", "DIA", "IWM"],
    kinds: ["article"],
    limit: 18,
  });
  expect(result.problems).toEqual([]);
});
it("keeps available panels when individual sources fail and retries failed context next time", async () => {
  mock.pulse.mockRejectedValueOnce(new Error("Offline"));
  mock.news.mockRejectedValueOnce(new Error("News offline"));
  const result = await loadMarketWatch("AAPL");
  expect(result.scan).not.toBeNull();
  expect(result.macro).toEqual([]);
  expect(result.headlines).toEqual([]);
  expect(result.problems).toEqual([
    "Stored macro data and calendar could not refresh.",
    "Stored headlines could not refresh.",
  ]);
  expect((await loadMarketWatch("AAPL")).problems).toEqual([]);
  expect(mock.pulse).toHaveBeenCalledTimes(2);
});
it("caches shared context and bounds snapshot history", async () => {
  for (let n = 0; n < 23; n++) {
    mock.scan.mockResolvedValueOnce({ rows: [], asOf: n, day: "2026-12-11" });
    await loadMarketWatch("AAPL");
  }
  expect(mock.pulse).toHaveBeenCalledOnce();
  expect(history.size).toBe(20);
  expect(history.has(0)).toBe(false);
  expect(history.has(22)).toBe(true);
});
it("reports a failed scanner while still returning calendar and news", async () => {
  mock.scan.mockRejectedValueOnce(new Error("Scanner offline"));
  const result = await loadMarketWatch("AAPL");
  expect(result.scan).toBeNull();
  expect(result.headlines).toHaveLength(1);
  expect(result.problems).toEqual(["Breadth and movers could not refresh."]);
});
