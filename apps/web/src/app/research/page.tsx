import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { getScreenerState, jobsCollection, listMyStocks, listStockStats } from "@strategy-lab/db";
import { SP500_AS_OF, SP500_SECTORS, sp500Members } from "@strategy-lab/shared";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { Screener, type ScreenerRow } from "@/components/research/Screener";
import { StockSearch } from "@/components/research/StockSearch";
import { BuyCheckForm } from "@/components/research/BuyCheckForm";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day } from "@/lib/format";
import { setUpScreener } from "./actions";

export const dynamic = "force-dynamic";

export default async function ResearchPage() {
  const db = getDb();
  const members = sp500Members();
  const [state, stats, mine, job] = await Promise.all([
    getScreenerState(db),
    listStockStats(
      db,
      members.map((m) => m.symbol),
    ),
    listMyStocks(db),
    jobsCollection(db).findOne({ type: "refresh-screener" }, { sort: { createdAt: -1 } }),
  ]);
  const bySymbol = new Map(members.map((m) => [m.symbol, m]));
  const onList = new Set(mine.map((s) => s.symbol));
  const rows: ScreenerRow[] = stats.map((s) => {
    const m = bySymbol.get(s.symbol)!;
    const { computedAt, ...rest } = s;
    void computedAt;
    return { ...rest, name: m.name, sector: m.sector, onList: onList.has(s.symbol) };
  });
  const running = job?.status === "queued" || job?.status === "running";
  const ready = rows.length >= 100;

  return (
    <AppShell>
      <AutoRefresh active={running && !ready} ms={3000} />
      <Stack spacing={3}>
        <div>
          <Typography variant="h1">Research</Typography>
          <Typography color="text.secondary">
            Look up any US stock or fund, or browse the S&amp;P 500 with simple filters.
          </Typography>
        </div>

        <PageExplainer>
          Look up a stock to see its prices next to the <Term k="sp500">S&amp;P 500</Term>, a few
          key facts, and its past year in plain numbers. “Ideas to explore” is a{" "}
          <Term k="screener">screener</Term>: ready-made filters that say what they check and what
          the catch is. A match means “worth reading about”, never “buy this”.
        </PageExplainer>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Look up a stock
            </Typography>
            <StockSearch autoFocus />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Try a ticker like AAPL or a name like “coca-cola”.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Thinking of buying?
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Pick a stock and an amount. See where today&apos;s price sits against its own history,
              what happened after earlier days like today, how it compares with the S&amp;P 500, and
              how much of your money would ride on it.
            </Typography>
            <BuyCheckForm />
          </CardContent>
        </Card>

        <Stack spacing={1}>
          <Typography variant="h2">Ideas to explore</Typography>
          <Typography variant="body2" color="text.secondary">
            Filters over today&apos;s {members.length} S&amp;P 500 companies
            {state.asOf ? `, using prices through ${day(state.asOf)}` : ""}.
          </Typography>
        </Stack>

        {ready ? (
          <>
            <Screener rows={rows} sectors={SP500_SECTORS} />
            <Alert severity="warning" variant="outlined">
              <Typography variant="subtitle2">Read the results with care</Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>
                <b>These describe the past.</b> Every filter looks backwards. A stock that matched
                “steady climber” last year can fall next month.
              </Typography>
              <Typography variant="body2">
                <b>Only today&apos;s winners are on the list.</b> The S&amp;P 500 list is as of{" "}
                {day(SP500_AS_OF)}; companies that shrank or failed were dropped from it, so history
                looks rosier than it was. That&apos;s called{" "}
                <Term k="survivorship">survivorship bias</Term>.
              </Typography>
            </Alert>
          </>
        ) : running ? (
          <Card>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Setting up the screener
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Downloading about ten years of daily prices for every S&amp;P 500 company, then
                working out their numbers. The first time takes roughly 5 to 15 minutes. You can
                leave this page; it&apos;ll be ready when you come back.
              </Typography>
              <LinearProgress
                variant={job?.progress ? "determinate" : "indeterminate"}
                value={job?.progress?.percent ?? 0}
              />
              <Typography variant="caption" color="text.secondary">
                {job?.progress?.message ??
                  (job?.status === "queued"
                    ? "Waiting for the worker (is npm run dev running?)"
                    : "")}
              </Typography>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Set up the screener
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                The screener needs prices for all ~500 S&amp;P 500 companies. Setting it up
                downloads them once from Alpaca (free; about 5 to 15 minutes), and the evening
                refresh keeps them current after that.
                {job?.status === "failed" &&
                  ` The last attempt failed: ${job.error ?? "unknown error"}.`}
              </Typography>
              <ActionButton action={setUpScreener} variant="contained">
                Set up the screener
              </ActionButton>
            </CardContent>
          </Card>
        )}
      </Stack>
    </AppShell>
  );
}
