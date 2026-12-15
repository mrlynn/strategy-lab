import Alert, { type AlertColor } from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { getJob, getSweep } from "@strategy-lab/db";
import { describeSquare } from "@strategy-lab/engine";
import type { ReadingLevel, SweepResult } from "@strategy-lab/shared";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { JobProgress } from "@/components/brand/JobProgress";
import { Heatmaps } from "@/components/grid/Heatmaps";
import { WalkForwardChart } from "@/components/grid/WalkForwardChart";
import { LinkButton } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, signedPct } from "@/lib/format";

export const dynamic = "force-dynamic";

const SEVERITY: Record<ReadingLevel, AlertColor> = {
  good: "success",
  caution: "warning",
  warning: "error",
  info: "info",
};

function Reading({
  title,
  level,
  headline,
  details,
}: {
  title: string;
  level: ReadingLevel;
  headline: string;
  details: string[];
}) {
  return (
    <Alert
      severity={SEVERITY[level]}
      variant="outlined"
      sx={{ "& .MuiAlert-message": { width: "100%" } }}
    >
      <AlertTitle sx={{ fontWeight: 700 }}>{title}</AlertTitle>
      <Typography variant="body1" sx={{ mb: 1 }}>
        {headline}
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {details.map((d) => (
          <Typography key={d} component="li" variant="body2">
            {d}
          </Typography>
        ))}
      </Box>
    </Alert>
  );
}

export default async function GridPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const sweep = await getSweep(db, id);
  if (!sweep) notFound();
  const job = sweep.status === "complete" ? null : await getJob(db, sweep.jobId.toHexString());
  const running = sweep.status === "queued" || sweep.status === "running";
  const r = sweep.result;
  const strategyId = sweep.strategyId.toHexString();
  const cells = (sweep.request.x.values.length * (sweep.request.y?.values.length ?? 1)) | 0;

  return (
    <AppShell>
      <AutoRefresh active={running} />
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Settings grid"
          title={sweep.strategyName}
          subtitle={
            sweep.yKnob
              ? `${sweep.xKnob.label} × ${sweep.yKnob.label}: ${cells} combinations, each a full backtest.`
              : `${sweep.xKnob.label}: ${cells} values, each a full backtest.`
          }
          meta={
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
              <Chip size="small" variant="outlined" label={`Rules v${sweep.strategyVersion}`} />
              <Chip
                size="small"
                variant="outlined"
                label={`${day(sweep.request.range.start)} to ${day(sweep.request.range.end)}`}
              />
              {r && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${r.runs} backtests in ${(r.ms / 1000).toFixed(1)} s`}
                />
              )}
            </Stack>
          }
          actions={
            <Stack direction="row" spacing={1}>
              <LinkButton variant="outlined" href={`/grids/new?strategy=${strategyId}`}>
                New grid
              </LinkButton>
              <LinkButton variant="outlined" href={`/strategies/${strategyId}`}>
                Open the rules
              </LinkButton>
            </Stack>
          }
        />

        {running && (
          <Card>
            <CardContent>
              <JobProgress
                percent={sweep.status === "queued" ? undefined : job?.progress?.percent}
                caption={
                  sweep.status === "queued"
                    ? "Waiting for the worker (is it running? npm run dev starts it)"
                    : `${job?.progress?.message ?? "Running"} · ${Math.round(job?.progress?.percent ?? 0)}%`
                }
              />
            </CardContent>
          </Card>
        )}
        {sweep.status === "failed" && (
          <Alert severity="error">
            <AlertTitle>The grid didn&apos;t finish</AlertTitle>
            {sweep.error ?? job?.error ?? "Unknown error."}
          </Alert>
        )}

        {r && (
          <>
            <PageExplainer>
              Two questions matter here. First, <b>is the idea robust?</b> If good squares form a
              broad patch, the idea works across many settings; a single bright square is usually
              luck. Second, <b>does the best-looking setting survive new data?</b> Compare where the
              ★ lands on the right-hand map, the <Term k="outOfSample">test years</Term> it was
              never tuned on. The <Term k="walkForward">walk-forward</Term> section below then
              answers the question you&apos;d really face: picking only from the past, what would
              you have made?
            </PageExplainer>

            <Reading
              title="What the heatmap says"
              level={r.grid.level}
              headline={r.grid.headline}
              details={r.grid.details}
            />

            <Card>
              <CardContent>
                <Heatmaps
                  cells={r.cells}
                  xKnob={r.xKnob}
                  yKnob={r.yKnob}
                  xValues={r.xValues}
                  yValues={r.yValues}
                  asWritten={r.asWritten}
                  bestPractice={r.grid.bestPractice}
                  benchmark={r.benchmark}
                  benchmarkSymbol={r.benchmarkSymbol}
                  range={r.range}
                  outOfSampleStart={r.outOfSampleStart}
                />
              </CardContent>
            </Card>

            <Typography variant="h5" component="h2" sx={{ fontWeight: 700, pt: 1 }}>
              Walk-forward: picking from the past, year by year
            </Typography>
            {r.walkForward ? (
              <WalkForwardSection r={r} />
            ) : (
              <Alert severity="info">{r.walkForwardSkipped ?? "No walk-forward test."}</Alert>
            )}
          </>
        )}
      </Stack>
    </AppShell>
  );
}

function WalkForwardSection({ r }: { r: SweepResult }) {
  const wf = r.walkForward!;
  const describe = describeSquare(r.xKnob, r.yKnob);
  const pickWords = (c: { x: number; y: number | null }) =>
    describe(c) + (c.x === r.asWritten.x && c.y === r.asWritten.y ? " (as written)" : "");
  return (
    <>
      <Reading
        title="The honest number"
        level={wf.level}
        headline={wf.headline}
        details={wf.details}
      />
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
        }}
      >
        {[
          {
            label: "Walk-forward picks",
            value: wf.annual.walkForward,
            note: "What you could really have made",
          },
          { label: `Holding ${r.benchmarkSymbol}`, value: wf.annual.hold, note: "Doing nothing" },
          {
            label: "Rules as written",
            value: wf.annual.asWritten,
            note: "Never changing a number",
          },
          {
            label: "Best square in hindsight",
            value: wf.annual.hindsight,
            note: "Only knowable afterwards",
          },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                {s.label}
              </Typography>
              <Typography variant="figure" component="p" sx={{ fontSize: 24, fontWeight: 600 }}>
                {signedPct(s.value)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                a year · {s.note}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            $1 traded through the test years
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Starting {day(wf.folds[0]?.testStart)}, the first year with {wf.trainYears} practice
            year
            {wf.trainYears === 1 ? "" : "s"} behind it.
          </Typography>
          <WalkForwardChart points={wf.curve} benchmark={r.benchmarkSymbol} />
        </CardContent>
      </Card>
      <Card>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Year traded</TableCell>
                <TableCell>Setting picked from the years before</TableCell>
                <TableCell align="right">
                  <Term k="practicePeriod">In its practice years</Term>
                </TableCell>
                <TableCell align="right">That year</TableCell>
                <TableCell align="right">As written</TableCell>
                <TableCell align="right">Holding {r.benchmarkSymbol}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {wf.folds.map((f) => (
                <TableRow key={f.label} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{f.label}</TableCell>
                  <TableCell>
                    {pickWords(f.pick)}
                    <Typography variant="caption" color="text.secondary" component="div">
                      picked from {day(f.trainStart)} to {day(f.trainEnd)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>
                    {signedPct(f.trainReturn)}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      fontWeight: 600,
                      color: f.testReturn >= f.holdReturn ? "success.main" : "error.main",
                    }}
                  >
                    {signedPct(f.testReturn)}
                  </TableCell>
                  <TableCell align="right">{signedPct(f.asWrittenReturn)}</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>
                    {signedPct(f.holdReturn)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ px: 2, py: 1.5 }}>
          &quot;In its practice years&quot; is the total over all the practice years together, the
          number that made it the pick. &quot;That year&quot; is green when it beat holding{" "}
          {r.benchmarkSymbol}. Costs and slippage are included, the same as in every backtest.
        </Typography>
      </Card>
    </>
  );
}
