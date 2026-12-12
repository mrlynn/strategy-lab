import "server-only";
import { listNews, loadEarnings } from "@strategy-lab/db";
import { upcomingCalendar } from "@strategy-lab/shared";
import { getDb } from "./db";
import { loadMarketPulse } from "./market-hub";
import { nyDate } from "./ny";
import { scan } from "./live/scanner";
import type { MarketWatchData } from "./market-watch-model";

let context: { until: number; promise: ReturnType<typeof loadContext> } | undefined;
async function loadContext() {
  const [pulse, earnings] = await Promise.all([loadMarketPulse(), loadEarnings(getDb())]);
  const calendar = upcomingCalendar(nyDate(), earnings?.items ?? [], 7);
  return {
    macro: pulse.tiles.filter((t) => ["vix", "tenYear", "oil", "dollar"].includes(t.key)),
    calendar: calendar.items,
    econRunsOut: calendar.econRunsOut,
    earningsUpdatedAt: earnings?.updatedAt.toISOString() ?? null,
  };
}
export const watchHistory = new Map<number, MarketWatchData>();
export async function loadMarketWatch(symbol: string): Promise<MarketWatchData> {
  if (!context || context.until < Date.now()) {
    const promise = loadContext();
    context = { until: Date.now() + 60_000, promise };
    promise.catch(() => {
      if (context?.promise === promise) context = undefined;
    });
  }
  const results = await Promise.allSettled([
    scan("sp500"),
    context.promise,
    listNews(getDb(), {
      symbols: [...new Set([symbol, "SPY", "QQQ", "DIA", "IWM"])],
      kinds: ["article"],
      from: new Date(Date.now() - 4 * 86400000),
      limit: 18,
    }),
  ]);
  const [scanResult, contextResult, newsResult] = results;
  const data: MarketWatchData = {
    fetchedAt: Date.now(),
    symbol,
    scan: scanResult.status === "fulfilled" ? scanResult.value : null,
    macro: [],
    calendar: [],
    econRunsOut: false,
    earningsUpdatedAt: null,
    ...(contextResult.status === "fulfilled" ? contextResult.value : {}),
    headlines:
      newsResult.status === "fulfilled"
        ? newsResult.value.map((n) => ({
            id: n._id,
            headline: n.headline,
            url: n.url,
            outlet: n.outlet ?? "Stored news",
            at: n.publishedAt.toISOString(),
            symbols: n.symbols,
          }))
        : [],
    problems: results.flatMap((r, i) =>
      r.status === "rejected"
        ? [
            `${["Breadth and movers", "Stored macro data and calendar", "Stored headlines"][i]} could not refresh.`,
          ]
        : [],
    ),
  };
  if (data.scan) {
    watchHistory.set(data.scan.asOf, data);
    while (watchHistory.size > 20) watchHistory.delete(watchHistory.keys().next().value!);
  }
  return data;
}
