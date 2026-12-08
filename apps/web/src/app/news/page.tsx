import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Newspaper from "@mui/icons-material/NewspaperRounded";
import {
  followedNewsSymbols,
  jobsCollection,
  listNews,
  listNewsRollups,
  newsStatus,
} from "@strategy-lab/db";
import { parseTickers, type Leaning } from "@strategy-lab/shared";
import { checkAllNews } from "./actions";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { CardLink, ChipLink, LinkButton } from "@/components/links";
import { NewsList } from "@/components/news/NewsList";
import { LeaningMeter } from "@/components/news/NewsRollupCard";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { SCORE_COLOR, toNewsView, toRollupView } from "@/lib/news";

export const dynamic = "force-dynamic";

const LEANINGS: { value: Leaning; label: string }[] = [
  { value: "positive", label: "Leans good" },
  { value: "negative", label: "Leans bad" },
  { value: "mixed", label: "Mixed" },
];

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const db = getDb();
  const followed = await followedNewsSymbols(db);
  const picked = parseTickers(one("symbol") ?? "").symbols[0];
  const leaning = LEANINGS.find((l) => l.value === one("leaning"))?.value;
  const [rollups, items, status, job] = await Promise.all([
    listNewsRollups(db, followed),
    listNews(db, {
      symbols: picked ? [picked] : followed,
      from: new Date(Date.now() - 60 * 86_400_000),
      ...(leaning ? { leaning } : {}),
      limit: 150,
    }),
    newsStatus(db),
    jobsCollection(db).findOne(
      { type: "refresh-news", "payload.symbols": { $exists: false } },
      { sort: { createdAt: -1 } },
    ),
  ]);
  const running = job != null && (job.status === "queued" || job.status === "running");
  const views = items.map((i) => toNewsView(i, picked ?? null));
  const tiles = rollups
    .map(toRollupView)
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score) || a.symbol.localeCompare(b.symbol));
  const without = followed.filter((s) => !rollups.some((r) => r.symbol === s));
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { symbol: picked, leaning, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/news?${s}` : "/news";
  };
  const report = status?.lastReport as
    { model?: string | null; aiProblem?: string; analyzed?: number; newItems?: number } | undefined;

  return (
    <AppShell>
      <AutoRefresh active={running} ms={5000} />
      <Stack spacing={3}>
        <PageHeader
          title="News"
          subtitle="What's been happening at the companies you follow, and what it could mean"
          actions={
            <ActionButton
              variant="outlined"
              action={checkAllNews}
              pendingLabel="Asking…"
              disabled={running}
            >
              {running ? "Checking…" : "Check for news now"}
            </ActionButton>
          }
        />
        <PageExplainer>
          every evening the lab collects news articles, company press releases and the
          companies&apos; own <Term k="secFiling">SEC filings</Term> (including{" "}
          <Term k="form4">insider trades</Term>) for your stocks, what you own, your price alerts,
          the ticker strip and what the politicians you follow bought. Then the AI on your computer
          reads each one and says whether it looks good or bad for the stock, how much it might
          matter, and the case against. It&apos;s a reading of the news, not a prediction or advice:
          public news is usually <Term k="pricedIn">priced in</Term> within minutes.
        </PageExplainer>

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
            </CardContent>
          </Card>
        )}
        {report?.aiProblem && !running && (
          <Alert severity="info">The AI didn&apos;t run last time: {report.aiProblem}</Alert>
        )}

        {followed.length === 0 ? (
          <EmptyState
            icon={<Newspaper />}
            title="No stocks to follow yet"
            action={
              <LinkButton variant="contained" href="/stocks">
                Add stocks
              </LinkButton>
            }
          >
            Add tickers to My stocks (or import what you own) and their news shows up here each
            evening. Any stock&apos;s page also has its own News section.
          </EmptyState>
        ) : (
          <>
            <Box>
              <Typography variant="h2" data-jump-label="At a glance" gutterBottom>
                <Term k="newsLeaning">How the news leans</Term>, stock by stock
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                The AI&apos;s summary of each stock&apos;s recent news, strongest leanings first.
                Open one for the reasons on both sides.
              </Typography>
              {tiles.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No summaries yet. They appear after the first news check
                  {status?.lastRunAt ? "" : " (tonight, or press Check for news now)"}.
                </Typography>
              ) : (
                <Grid container spacing={2}>
                  {tiles.map((r) => (
                    <Grid key={r.symbol} size={{ xs: 12, sm: 6, lg: 4 }}>
                      <Card sx={{ height: "100%" }}>
                        <CardLink
                          href={`/stocks/${encodeURIComponent(r.symbol)}#news`}
                          sx={{ height: "100%" }}
                        >
                          <CardContent>
                            <Stack spacing={1}>
                              <Stack
                                direction="row"
                                sx={{ justifyContent: "space-between", alignItems: "baseline" }}
                              >
                                <Typography variant="h3">{r.symbol}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {r.itemCount} items · {r.confidence} confidence
                                </Typography>
                              </Stack>
                              <Typography
                                variant="subtitle2"
                                sx={{ color: `${SCORE_COLOR[r.score]}.main` }}
                              >
                                {r.scoreLabel}
                              </Typography>
                              <LeaningMeter score={r.score} />
                              <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{
                                  display: "-webkit-box",
                                  WebkitLineClamp: 3,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                }}
                              >
                                {r.headline}
                              </Typography>
                            </Stack>
                          </CardContent>
                        </CardLink>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              )}
              {without.length > 0 && tiles.length > 0 && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mt: 1.5 }}
                >
                  No summary yet for {without.slice(0, 20).join(", ")}
                  {without.length > 20 ? ` and ${without.length - 20} more` : ""} (no recent news,
                  or not read yet).
                </Typography>
              )}
            </Box>

            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="h2" data-jump-label="Latest">
                    Latest, last 60 days
                  </Typography>
                  <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
                    <ChipLink
                      href={qs({ symbol: undefined })}
                      label="All stocks"
                      color={picked ? "default" : "primary"}
                      size="small"
                    />
                    {followed.slice(0, 40).map((s) => (
                      <ChipLink
                        key={s}
                        href={qs({ symbol: s })}
                        label={s}
                        size="small"
                        color={picked === s ? "primary" : "default"}
                        variant={picked === s ? "filled" : "outlined"}
                      />
                    ))}
                  </Stack>
                  <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
                    <ChipLink
                      href={qs({ leaning: undefined })}
                      label="Any leaning"
                      size="small"
                      color={leaning ? "default" : "primary"}
                    />
                    {LEANINGS.map((l) => (
                      <ChipLink
                        key={l.value}
                        href={qs({ leaning: l.value })}
                        label={l.label}
                        size="small"
                        color={leaning === l.value ? "primary" : "default"}
                        variant={leaning === l.value ? "filled" : "outlined"}
                      />
                    ))}
                  </Stack>
                  <NewsList
                    items={views}
                    showSymbols={!picked}
                    initial={25}
                    emptyText={
                      status?.lastRunAt
                        ? "Nothing matches. Try another stock or leaning."
                        : "No news yet. It's collected each evening, or press Check for news now."
                    }
                  />
                </Stack>
              </CardContent>
            </Card>
          </>
        )}
        {status?.lastRunAt && (
          <Typography variant="caption" color="text.secondary">
            Last checked{" "}
            {status.lastRunAt.toLocaleString("en-US", {
              timeZone: "America/New_York",
              dateStyle: "medium",
              timeStyle: "short",
            })}
            {report?.model ? ` · read by ${report.model}` : ""}
            {report?.newItems != null
              ? ` · ${report.newItems} new items, ${report.analyzed ?? 0} read by the AI`
              : ""}
            . Sources: news via Alpaca (Benzinga and press releases), SEC EDGAR filings, and Finnhub
            if you&apos;ve added a free key.
          </Typography>
        )}
      </Stack>
    </AppShell>
  );
}
