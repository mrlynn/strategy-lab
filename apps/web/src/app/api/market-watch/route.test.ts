import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/auth", () => ({ auth: vi.fn(async () => ({ user: { name: "Test" } })) }));
vi.mock("@/lib/market-watch", () => ({
  loadMarketWatch: vi.fn(async (symbol: string) => ({ symbol, problems: [] })),
}));
const { GET } = await import("./route");
const { auth } = await import("@/auth");
const { loadMarketWatch } = await import("@/lib/market-watch");
afterEach(() => vi.clearAllMocks());
it("requires a session before reading market data", async () => {
  vi.mocked(auth).mockResolvedValueOnce(null as never);
  expect((await GET(new Request("http://localhost/api/market-watch"))).status).toBe(401);
  expect(loadMarketWatch).not.toHaveBeenCalled();
});
it("normalizes the selection and never caches private dashboard responses", async () => {
  const response = await GET(new Request("http://localhost/api/market-watch?symbol=brk.b"));
  expect(await response.json()).toMatchObject({ symbol: "BRK.B" });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(loadMarketWatch).toHaveBeenCalledWith("BRK.B");
});
it("defaults to SPY and rejects malformed tickers", async () => {
  expect(await (await GET(new Request("http://localhost/api/market-watch"))).json()).toMatchObject({
    symbol: "SPY",
  });
  expect(
    (await GET(new Request("http://localhost/api/market-watch?symbol=AAPL,MSFT"))).status,
  ).toBe(400);
});
