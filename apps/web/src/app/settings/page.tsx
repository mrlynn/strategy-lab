import Stack from "@mui/material/Stack";
import {
  getTickerSettings,
  jobsCollection,
  lastBarDates,
  listMyStocks,
  rsuGrantsCollection,
  stockProfilesCollection,
  symbolDirectoryCollection,
} from "@strategy-lab/db";
import { TICKER_STARTERS } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { getDb } from "@/lib/db";
import { ETF_NAMES } from "@/lib/format";
import { TickerSettingsForm, type SymbolStatus } from "./TickerSettingsForm";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

async function load() {
  const db = getDb();
  const [settings, myStocks, awards] = await Promise.all([
    getTickerSettings(db),
    listMyStocks(db),
    rsuGrantsCollection(db).distinct("symbol") as Promise<string[]>,
  ]);
  const own = [...new Set([...myStocks.map((s) => s.symbol), ...awards])].sort();
  const all = [...new Set([...settings.symbols, ...own, ...TICKER_STARTERS])];
  const [last, jobs, missing, names] = await Promise.all([
    lastBarDates(db, all),
    jobsCollection(db)
      .find(
        {
          type: "look-up-stock",
          "payload.symbol": { $in: all },
          status: { $in: ["queued", "running"] },
        },
        { projection: { "payload.symbol": 1 } },
      )
      .toArray(),
    stockProfilesCollection(db)
      .find({ symbol: { $in: all }, notFound: true }, { projection: { symbol: 1 } })
      .toArray(),
    symbolDirectoryCollection(db)
      .find({ symbol: { $in: all } }, { projection: { symbol: 1, name: 1 } })
      .toArray(),
  ]);
  const busy = new Set(jobs.map((j) => (j.payload as { symbol: string }).symbol));
  const gone = new Set(missing.map((d) => d.symbol));
  const nameOf = new Map(names.map((n) => [n.symbol, n.name]));
  const status: Record<string, SymbolStatus> = {};
  for (const s of all) {
    status[s] = {
      name: ETF_NAMES[s] ?? nameOf.get(s) ?? null,
      lastDate: last[s] ?? null,
      state: last[s]
        ? "ready"
        : busy.has(s)
          ? "downloading"
          : gone.has(s)
            ? "not-found"
            : "missing",
    };
  }
  return { settings, own, status };
}

export default async function SettingsPage() {
  const { settings, own, status } = await load();
  const downloading = Object.values(status).some((s) => s.state === "downloading");
  return (
    <AppShell>
      <AutoRefresh active={downloading} ms={4000} />
      <Stack spacing={3} sx={{ maxWidth: 760 }}>
        <PageHeader
          title="Settings"
          subtitle="Choose what the price ticker shows and how it moves."
        />
        <PageExplainer>
          the strip of prices scrolling across the top of every page is a quick glance at how the
          market and your stocks did on the last trading day. Pick which tickers it shows, in what
          order, and how fast it moves. Click any price in the strip to open that stock&apos;s page.
        </PageExplainer>
        <TickerSettingsForm
          initial={settings}
          status={status}
          own={own}
          starters={[...TICKER_STARTERS]}
        />
      </Stack>
    </AppShell>
  );
}
