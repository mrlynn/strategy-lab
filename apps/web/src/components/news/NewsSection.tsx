import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  enqueueJob,
  getNewsRollup,
  getNewsSymbol,
  jobsCollection,
  listNews,
  type PoliticianTradeDoc,
} from "@strategy-lab/db";
import { checkNewsFor } from "@/app/news/actions";
import { ActionButton } from "@/components/ActionButton";
import { TextLink } from "@/components/links";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { newsAroundTrades, toNewsView, toRollupView } from "@/lib/news";
import { NewsList } from "./NewsList";
import { NewsRollupCard } from "./NewsRollupCard";
import { PoliticianNewsCard } from "./PoliticianNewsCard";

const HOUR = 3_600_000;

/**
 * News on a stock's page: the AI's roll-up, news around politicians' trades,
 * and every item. The first visit each day asks the worker for a fresh look.
 */
export async function NewsSection({
  symbol,
  series,
  politicianTrades,
}: {
  symbol: string;
  series: { dates: string[]; closes: number[] } | null;
  politicianTrades: PoliticianTradeDoc[];
}) {
  const db = getDb();
  const since = new Date(Date.now() - 400 * 24 * HOUR);
  const [state, rollup, items, job] = await Promise.all([
    getNewsSymbol(db, symbol),
    getNewsRollup(db, symbol),
    listNews(db, { symbols: [symbol], from: since, limit: 300 }),
    jobsCollection(db).findOne(
      { type: "refresh-news", "payload.symbols": symbol },
      { sort: { createdAt: -1 } },
    ),
  ]);
  const running = job != null && (job.status === "queued" || job.status === "running");
  if (!running && (!state?.deepAt || Date.now() - state.deepAt.getTime() > 20 * HOUR)) {
    await enqueueJob(
      db,
      "refresh-news",
      { symbols: [symbol], deep: true },
      {
        dedupeKey: `refresh-news:${symbol}:${new Date().toISOString().slice(0, 10)}`,
        maxAttempts: 1,
      },
    );
  }
  const working = running || !state?.deepAt;
  const views = items.map((i) => toNewsView(i, symbol, series ?? undefined));
  const rv = rollup ? toRollupView(rollup) : null;
  const around = newsAroundTrades(politicianTrades, views);
  const result =
    job?.status === "complete"
      ? (job.result as
          | {
              aiProblem?: string;
              sources?: { sec: boolean; finnhub: boolean };
              warnings?: string[];
            }
          | undefined)
      : undefined;

  return (
    <Stack spacing={2} id="news" sx={{ scrollMarginTop: 96 }}>
      <AutoRefresh active={working} ms={4000} />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{ alignItems: { sm: "flex-end" }, justifyContent: "space-between" }}
      >
        <Stack spacing={0.5}>
          <Typography variant="h2" data-jump-label="News">
            News and filings
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Articles and company press releases, plus the company&apos;s own{" "}
            <Term k="secFiling">SEC filings</Term> and <Term k="form4">insider trades</Term>, read
            by the AI on your computer. More on the <TextLink href="/news">News page</TextLink>.
          </Typography>
        </Stack>
        <ActionButton
          size="small"
          variant="outlined"
          action={checkNewsFor.bind(null, symbol)}
          pendingLabel="Asking…"
          disabled={running}
        >
          {running ? "Checking…" : "Check for news now"}
        </ActionButton>
      </Stack>

      {running && (
        <Card>
          <CardContent>
            <Typography variant="body2" gutterBottom>
              {job?.status === "queued"
                ? "Waiting for the worker (is npm run dev running?)."
                : (job?.progress?.message ?? "Fetching news…")}
            </Typography>
            <LinearProgress
              variant={job?.progress ? "determinate" : "indeterminate"}
              value={job?.progress?.percent ?? 0}
            />
            <Typography variant="caption" color="text.secondary">
              The AI reads each item in a few seconds; the first look at a stock can take a few
              minutes. This fills in by itself.
            </Typography>
          </CardContent>
        </Card>
      )}

      {result?.aiProblem && !running && (
        <Alert severity="info">
          The news is here, but the AI couldn&apos;t read it: {result.aiProblem}
        </Alert>
      )}
      {result?.sources && !result.sources.sec && (
        <Alert severity="info">
          SEC filings and insider trades are off. Add <code>SEC_CONTACT_EMAIL=you@example.com</code>{" "}
          to .env.local (the SEC asks every program for a contact email) and restart.
        </Alert>
      )}

      {rv ? (
        <NewsRollupCard rollup={rv} />
      ) : (
        !working && (
          <Typography variant="body2" color="text.secondary">
            {items.length
              ? "No AI summary yet. It's written after the AI reads the items below."
              : `No news or filings found for ${symbol} in the last year.`}
          </Typography>
        )
      )}

      <PoliticianNewsCard
        symbol={symbol}
        trades={around}
        aiNote={rv?.politicians ?? null}
        itemIds={rv?.itemIds ?? []}
      />

      {views.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="h3" gutterBottom>
              Everything, newest first
            </Typography>
            <NewsList items={views} />
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
