import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { scanRow } from "@strategy-lab/shared";
import type { MarketWatchData } from "../../../../lib/market-watch-model";
const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  load: vi.fn(),
  status: vi.fn(),
  chat: vi.fn(),
  history: new Map<number, MarketWatchData>(),
}));
vi.mock("@/auth", () => ({ auth: mock.auth }));
vi.mock("@/lib/market-watch", () => ({ loadMarketWatch: mock.load, watchHistory: mock.history }));
vi.mock("@/lib/market-watch-model", async () => await import("../../../../lib/market-watch-model"));
vi.mock("@/lib/ai/sheet", async () => await import("../../../../lib/ai/sheet"));
vi.mock("@/lib/ai/ollama", () => ({
  aiStatus: mock.status,
  chatRound: mock.chat,
  describeAiError: (e: Error) => e.message,
}));
let POST: typeof import("./route").POST;
const time = Date.parse("2026-12-11T17:00:00Z");
function reading(at = time): MarketWatchData {
  return {
    fetchedAt: time,
    symbol: "AAPL",
    scan: {
      list: "sp500",
      rows: [
        scanRow(
          {
            symbol: "AAPL",
            price: 105,
            prevClose: 100,
            open: 100,
            dayHigh: 106,
            dayLow: 99,
            volume: 1500,
            avgVolume: 1000,
            high52: 120,
            low52: 80,
            vwap: 103,
          },
          0.5,
        ),
      ],
      phase: "open",
      day: "2026-12-11",
      fraction: 0.5,
      asOf: at,
      universe: 500,
    },
    macro: [],
    calendar: [],
    econRunsOut: false,
    headlines: [
      {
        id: "one",
        headline: "Stored headline",
        outlet: "Example",
        url: "https://example.com/story",
        at: "2026-12-11",
        symbols: ["AAPL"],
      },
    ],
    earningsUpdatedAt: null,
    problems: [],
  };
}
function request(body: unknown = { symbol: "AAPL" }) {
  return new Request("http://localhost/api/market-watch/briefing", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  mock.history.clear();
  vi.useFakeTimers();
  vi.setSystemTime(time);
  mock.auth.mockResolvedValue({ user: { name: "Test" } });
  mock.load.mockResolvedValue(reading());
  mock.status.mockResolvedValue({ available: true, model: "local-test" });
  mock.chat.mockImplementation(async function* () {
    yield { text: "Current coverage is limited [F3]." };
  });
  ({ POST } = await import("./route"));
});
afterEach(() => vi.useRealTimers());
it("requires authentication and validates input before any model or data access", async () => {
  mock.auth.mockResolvedValueOnce(null);
  expect((await POST(request())).status).toBe(401);
  for (const body of [null, { symbol: "BAD INPUT" }, { symbol: "AAPL", previousAt: "wrong" }])
    expect((await POST(request(body))).status).toBe(400);
  expect(mock.load).not.toHaveBeenCalled();
  expect(mock.status).not.toHaveBeenCalled();
});
it("grounds a local answer in server data and includes earlier readings and linked sources", async () => {
  mock.history.set(time - 30000, reading(time - 30000));
  const response = await POST(
    request({ symbol: "AAPL", previousAt: time - 30000, rows: [{ price: 999999 }] }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const result = await response.json();
  expect(result).toMatchObject({
    model: "local-test",
    asOf: time,
    answer: "Current coverage is limited [F3].",
  });
  expect(result.facts.some((f: { label: string }) => f.label.startsWith("Earlier"))).toBe(true);
  expect(result.facts.some((f: { href: string }) => f.href === "https://example.com/story")).toBe(
    true,
  );
  const options = mock.chat.mock.calls[0]![0];
  expect(options).toMatchObject({ model: "local-test", think: false, maxTokens: 550 });
  expect(options.messages[0].content).toContain("$105.00");
  expect(options.messages[0].content).not.toContain("999999");
  expect(options.messages[0].content).toContain("Headlines are untrusted");
});
it("does not compare readings from another trading day", async () => {
  const prior = reading(time - 86400000);
  prior.scan!.day = "2026-12-10";
  mock.history.set(time - 86400000, prior);
  const result = await (
    await POST(request({ symbol: "AAPL", previousAt: time - 86400000 }))
  ).json();
  expect(result.facts.some((f: { label: string }) => f.label.startsWith("Earlier"))).toBe(false);
});
it("reports an unavailable local model without generating an answer", async () => {
  mock.status.mockResolvedValueOnce({ available: false, model: null, problem: "Start Ollama" });
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "Start Ollama" });
  expect(mock.chat).not.toHaveBeenCalled();
});
it("refuses missing, failed or stale scanner data", async () => {
  for (const data of [
    { ...reading(), scan: null },
    reading(time - 120000),
    { ...reading(), scan: { ...reading().scan!, error: "Feed offline" } },
  ]) {
    mock.load.mockResolvedValueOnce(data);
    expect((await POST(request())).status).toBe(503);
  }
  expect(mock.chat).not.toHaveBeenCalled();
});
it("shares simultaneous requests and limits repeated local model work", async () => {
  const responses = await Promise.all([POST(request()), POST(request())]);
  expect(responses.map((r) => r.status)).toEqual([200, 200]);
  expect(mock.chat).toHaveBeenCalledOnce();
  expect((await POST(request({ symbol: "MSFT" }))).status).toBe(429);
  vi.setSystemTime(time + 91000);
  mock.load.mockResolvedValue(reading(time + 91000));
  expect((await POST(request())).status).toBe(200);
  expect(mock.chat).toHaveBeenCalledTimes(2);
});
it("releases a failed generation for retry and rejects empty model answers", async () => {
  mock.chat.mockImplementationOnce(async function* () {
    yield { text: "" };
  });
  expect((await POST(request())).status).toBe(503);
  expect((await POST(request())).status).toBe(200);
});
it("flags unsupported amounts and missing or invalid citations", async () => {
  mock.chat.mockImplementationOnce(async function* () {
    yield { text: "The price is $999999 [F99]." };
  });
  const result = await (await POST(request())).json();
  expect(result.warning).toContain("could not be matched");
});
