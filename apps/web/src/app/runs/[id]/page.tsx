import Accordion from "@mui/material/Accordion";
import { FIGURE } from "@/fonts";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
  getRun,
  getStrategy,
  getStrategyVersion,
  isFollowed,
  isObjectId,
  listTrades,
  runNumber,
} from "@strategy-lab/db";
import { describeStrategy, drawdownSeries, monthlyReturns } from "@strategy-lab/engine";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AskAiCard } from "@/components/assistant/AskAiCard";
import { ActionButton } from "@/components/ActionButton";
import { LinkButton } from "@/components/links";
import { Term } from "@/components/Term";
import { MetricsTable } from "@/components/run/MetricsTable";
import { MonthlyReturns } from "@/components/run/MonthlyReturns";
import { RunCharts, type ChartPoint } from "@/components/run/RunCharts";
import { TradeList } from "@/components/run/TradeList";
import { VerdictBanner } from "@/components/run/Verdict";
import { getDb } from "@/lib/db";
import { day, pct } from "@/lib/format";
import { toTradeItem } from "@/lib/views";
import { followStrategyVersion } from "@/app/today/actions";
import { PageHeader } from "@/components/PageHeader";
import { JumpBar } from "@/components/JumpBar";
import { MarketBeatCard } from "@/components/brand/MarketBeat";
import { RollingNumber } from "@/components/brand/RollingNumber";
import { toneOf } from "@/components/brand/rollFigures";
import { marketBeat } from "@/lib/delight";
import { LabReport } from "@/components/run/LabReport";
import { ShareResult } from "@/components/run/ShareResult";
import { runReport } from "@/lib/run-report";

export const dynamic = "force-dynamic";

function Section({
  title,
  children,
  sub,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent>
        <Typography variant="h2" gutterBottom={!sub}>
          {title}
        </Typography>
        {sub && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {sub}
          </Typography>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  const db = getDb();
  const run = await getRun(db, id);
  if (!run) notFound();
  const [strategy, version, tradeDocs, followed, number] = await Promise.all([
    getStrategy(db, run.strategyId),
    getStrategyVersion(db, run.strategyVersionId),
    listTrades(db, run._id),
    isFollowed(db, run.strategyVersionId),
    runNumber(db, run._id),
  ]);
  const report = runReport(run, number, strategy, version);
  const trades = tradeDocs.map(toTradeItem);
  const equity = run.equity ?? [];
  const dd = drawdownSeries(equity);
  const points: ChartPoint[] = equity.map((p, i) => ({
    date: p.date,
    equity: p.equity,
    benchmark: p.benchmark,
    ddStrategy: dd[i]!.strategy,
    ddBenchmark: dd[i]!.benchmark,
  }));
  const months = monthlyReturns(equity);
  const bench = run.benchmark?.symbol ?? "SPY";
  const paramValues = Object.fromEntries(
    Object.entries(version?.spec.parameters ?? {}).map(([k, p]) => [k, p.default]),
  );
  let rules: string[];
  try {
    rules = version ? describeStrategy(version.spec, paramValues) : [];
  } catch {
    rules = [];
  }
  const full = run.metrics?.full;
  const benchFull = run.benchmark?.metrics.full;
  const beat =
    run.status === "complete"
      ? marketBeat(run.metrics?.outOfSample, run.benchmark?.metrics.outOfSample)
      : null;

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow={
            <>
              <Term k="backtest">Backtest</Term> result
            </>
          }
          title={strategy?.name ?? "Deleted strategy"}
          subtitle={
            <>
              {day(run.range.start)} to {day(run.range.end)}. Training period until{" "}
              {day(run.split.outOfSampleStart)}, test period after. Prices as stored on{" "}
              {day(run.snapshotAsOf)}. Run {day(run.createdAt.toISOString())}.
            </>
          }
          meta={
            <>
              <Chip
                size="small"
                label={`Run ${report.label}`}
                sx={{ ...FIGURE, fontSize: "0.75rem" }}
              />
              <Chip size="small" label={`Version ${run.strategyVersion}`} />
            </>
          }
          actions={
            <>
              {version &&
                (followed ? (
                  <LinkButton variant="outlined" href="/today">
                    Followed on Today
                  </LinkButton>
                ) : (
                  <ActionButton
                    variant="contained"
                    action={followStrategyVersion.bind(null, run.strategyVersionId.toHexString())}
                    pendingLabel="Adding…"
                    doneLabel="Followed on Today"
                  >
                    Follow on Today page
                  </ActionButton>
                ))}
              {strategy && (
                <LinkButton variant="outlined" href={`/strategies/${strategy._id.toHexString()}`}>
                  Edit rules and rerun
                </LinkButton>
              )}
              {strategy && (
                <LinkButton
                  variant="outlined"
                  href={`/grids/new?strategy=${strategy._id.toHexString()}`}
                >
                  Try many settings
                </LinkButton>
              )}
            </>
          }
        />
        <JumpBar />

        <LabReport
          label={report.label}
          fields={report.fields}
          checks={report.checks}
          sealed={report.sealed}
          signedBy={report.signedBy}
          signedOn={report.signedOn}
          actions={
            run.status === "complete" ? (
              <ShareResult runId={run._id.toHexString()} runLabel={report.label} />
            ) : undefined
          }
        />

        {run.verdict && <VerdictBanner verdict={run.verdict} />}

        {beat && (
          <MarketBeatCard
            runId={run._id.toHexString()}
            benchmark={bench}
            strategyReturn={beat.strategy}
            benchmarkReturn={beat.benchmark}
          />
        )}

        {run.status === "complete" && <AskAiCard runId={run._id.toHexString()} />}

        {full && benchFull && (
          <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
            {[
              {
                k: "totalReturn",
                label: "Whole run: strategy",
                value: pct(full.totalReturn),
                change: full.totalReturn,
                sub: `${pct(full.cagr)} a year, worst drop ${pct(full.maxDrawdown)}`,
              },
              {
                k: "benchmark",
                label: `Whole run: holding ${bench}`,
                value: pct(benchFull.totalReturn),
                change: null,
                sub: `${pct(benchFull.cagr)} a year, worst drop ${pct(benchFull.maxDrawdown)}`,
              },
              {
                k: "tradeCount",
                label: "Trades",
                value: String(full.tradeCount),
                change: null,
                sub: `${pct(full.exposure, 0)} of days invested`,
              },
            ].map((s) => (
              <Card key={s.label} sx={{ flex: 1 }}>
                <CardContent>
                  <Typography variant="body2" color="text.secondary">
                    <Term k={s.k}>{s.label}</Term>
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "1.75rem",
                      fontWeight: 600,
                      ...FIGURE,
                    }}
                  >
                    <RollingNumber text={s.value} tone={toneOf(s.change)} />
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {s.sub}
                  </Typography>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )}

        {rules.length > 0 && (
          <Section title="What the rules did">
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
              {rules.map((l) => (
                <Typography key={l} component="li" variant="body2">
                  {l}
                </Typography>
              ))}
            </Box>
            {run.firstTradableDate && run.firstTradableDate > run.range.start && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                The indicators needed history before they had values (the{" "}
                <Term k="warmUp">warm-up period</Term>), so the first possible trade was on{" "}
                {day(run.firstTradableDate)}.
              </Typography>
            )}
          </Section>
        )}

        {run.metrics && run.benchmark && (
          <Section
            title="Training period vs test period"
            sub={
              <>
                The rules were judged twice: on the earlier{" "}
                <Term k="inSample">training period</Term>, where tinkering is allowed, and on the
                later <Term k="outOfSample">test period</Term>, kept aside to check them. A strategy
                that shines in training and fades in testing has probably been{" "}
                <Term k="overfitting">overfitted</Term>. Each period is also compared with simply
                holding {bench}.
              </>
            }
          >
            <MetricsTable metrics={run.metrics} benchmark={run.benchmark} />
          </Section>
        )}

        {points.length > 1 && (
          <Section title="Over time">
            <RunCharts
              points={points}
              outOfSampleStart={run.split.outOfSampleStart}
              benchmark={bench}
            />
          </Section>
        )}

        {months.length > 0 && (
          <Section title="Month by month">
            <MonthlyReturns rows={months} benchmark={bench} />
          </Section>
        )}

        <Section
          title="Every trade"
          sub="Each simulated buy and sale, so you can check any of them by hand."
        >
          <TradeList trades={trades} />
        </Section>

        {(run.notes?.length ?? 0) > 0 && (
          <Accordion variant="outlined" disableGutters>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography>
                Things the simulator handled along the way ({run.notes!.length})
              </Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Splits, dividends, orders cut down because cash ran short, and missing days.
              </Typography>
              <Stack spacing={0.5}>
                {run.notes!.slice(0, 300).map((n, i) => (
                  <Typography key={i} variant="body2">
                    <b>{day(n.date)}</b>
                    {n.symbol ? ` ${n.symbol}` : ""}: {n.message}
                  </Typography>
                ))}
                {run.notes!.length > 300 && (
                  <Alert severity="info">Showing the first 300 of {run.notes!.length}.</Alert>
                )}
              </Stack>
            </AccordionDetails>
          </Accordion>
        )}
      </Stack>
    </AppShell>
  );
}
