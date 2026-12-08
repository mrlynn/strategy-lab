import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listRuns, listStrategies } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { LinkButton, TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { loadCoverage } from "@/lib/coverage";
import { getDb } from "@/lib/db";
import { day, pct } from "@/lib/format";
import { toRunItem } from "@/lib/views";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    title: "Pick an idea",
    body: (
      <>
        Start with one of the ready-made examples on the Strategies page. Each one explains its idea
        in plain words. Hover any underlined word for what it means.
      </>
    ),
  },
  {
    title: "Run a backtest",
    body: (
      <>
        A <Term k="backtest">backtest</Term> replays the rules over years of real prices, with
        trading costs, deciding after each close and trading at the next open.
      </>
    ),
  },
  {
    title: "Read the verdict",
    body: (
      <>
        The result page starts with a plain answer, then compares the{" "}
        <Term k="inSample">training period</Term> with the <Term k="outOfSample">test period</Term>{" "}
        and with simply holding SPY.
      </>
    ),
  },
  {
    title: "Change one thing and rerun",
    body: (
      <>
        Tweak a rule and run again. Every run keeps the exact rules it used. Watch the test period:
        if it only looks good in training, that&apos;s <Term k="overfitting">overfitting</Term>.
      </>
    ),
  },
];

export default async function LabPage() {
  const db = getDb();
  let error: string | null = null;
  let data: Awaited<ReturnType<typeof load>> | null = null;
  async function load() {
    const [strategies, runs, coverage] = await Promise.all([
      listStrategies(db),
      listRuns(db, { limit: 5 }),
      loadCoverage(),
    ]);
    const names = new Map(strategies.map((s) => [s._id.toHexString(), s.name]));
    return { strategies, runs: runs.map((r) => toRunItem(r, names)), coverage };
  }
  try {
    data = await load();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Backtest lab"
          subtitle={
            <>
              The advanced side of the lab: write your own rules, replay them over years of prices
              and see whether they would have beaten simply holding. Nothing here is needed for the
              daily routine on <TextLink href="/start">Start here</TextLink>.
            </>
          }
        />
        {error && <Alert severity="error">Can&apos;t reach the database: {error}</Alert>}
        {data && data.coverage.symbols.length === 0 && (
          <Alert severity="warning">
            No prices downloaded yet, so backtests have nothing to run on. Run{" "}
            <code>npm run data:backfill</code> once (see the README, “Getting market data”).
          </Alert>
        )}
        {data && data.coverage.symbols.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            Prices stored for {data.coverage.symbols.length} tickers, {day(data.coverage.first)} to{" "}
            {day(data.coverage.last)}.
          </Typography>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              How to use this
            </Typography>
            <Stack direction={{ xs: "column", md: "row" }} spacing={3}>
              {STEPS.map((s, i) => (
                <Stack key={s.title} spacing={0.5} sx={{ flex: 1 }}>
                  <Chip size="small" label={`Step ${i + 1}`} sx={{ alignSelf: "flex-start" }} />
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    {s.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {s.body}
                  </Typography>
                </Stack>
              ))}
            </Stack>
            <Stack direction="row" spacing={1} sx={{ mt: 3 }}>
              <LinkButton variant="contained" href="/strategies/new?example=trend-filter">
                Try the simplest example
              </LinkButton>
              <LinkButton href="/strategies">See all examples</LinkButton>
            </Stack>
          </CardContent>
        </Card>

        {data && data.runs.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Latest backtests
              </Typography>
              <Stack spacing={1.5}>
                {data.runs.map((r) => (
                  <Stack key={r.id} direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextLink href={`/runs/${r.id}`} sx={{ minWidth: 260 }}>
                      {r.strategyName} v{r.strategyVersion}
                    </TextLink>
                    <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                      {r.verdict?.headline ?? ""} Test period {pct(r.metrics?.outOfSample?.cagr)} a
                      year vs {pct(r.benchmark?.metrics.outOfSample?.cagr)} holding{" "}
                      {r.benchmark?.symbol ?? "SPY"}.
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}
      </Stack>
    </AppShell>
  );
}
