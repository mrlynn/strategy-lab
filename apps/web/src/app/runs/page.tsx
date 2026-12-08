import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip, { type ChipProps } from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  isObjectId,
  listPendingBacktests,
  listRuns,
  listStrategies,
  strategyVersionsCollection,
} from "@strategy-lab/db";
import type { Verdict } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { AppShell } from "@/components/AppShell";
import { LinkButton, TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { getDb } from "@/lib/db";
import { day, pct } from "@/lib/format";
import { toPendingItem, toRunItem } from "@/lib/views";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

const VERDICT_CHIP: Record<Verdict["level"], { label: string; color: ChipProps["color"] }> = {
  good: { label: "Worth a look", color: "success" },
  caution: { label: "Not convincing", color: "warning" },
  warning: { label: "Fell apart", color: "error" },
  info: { label: "No trades", color: "default" },
};

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{ strategy?: string }>;
}) {
  const { strategy } = await searchParams;
  const filter = strategy && isObjectId(strategy) ? strategy : undefined;
  const db = getDb();
  const [runsDocs, strategies, pendingDocs] = await Promise.all([
    listRuns(db, { ...(filter ? { strategyId: filter } : {}), limit: 200 }),
    listStrategies(db),
    listPendingBacktests(db),
  ]);
  const names = new Map(strategies.map((s) => [s._id.toHexString(), s.name]));
  const runs = runsDocs.map((r) => toRunItem(r, names));
  const pending = pendingDocs.map(toPendingItem);

  // Name pending jobs by their strategy version.
  const versionIds = pending.map((p) => p.strategyVersionId).filter(isObjectId);
  const versions = versionIds.length
    ? await strategyVersionsCollection(db)
        .find({ _id: { $in: versionIds.map((v) => new ObjectId(v)) } }, { projection: { spec: 0 } })
        .toArray()
    : [];
  const versionName = new Map(
    versions.map((v) => [
      v._id.toHexString(),
      `${names.get(v.strategyId.toHexString()) ?? "?"} v${v.version}`,
    ]),
  );
  const active = pending.some((p) => p.status === "queued" || p.status === "running");

  return (
    <AppShell>
      <AutoRefresh active={active} />
      <Stack spacing={3}>
        <PageHeader
          eyebrow={filter && names.get(filter) ? "Past tests" : undefined}
          title={filter && names.get(filter) ? names.get(filter) : "Past tests"}
          subtitle="Every run is kept, with the exact rules version it used. The most useful column is the test period: how the rules did on data they weren't tuned on, next to just holding the benchmark."
          actions={
            filter ? (
              <LinkButton variant="outlined" href="/runs">
                Show all strategies
              </LinkButton>
            ) : undefined
          }
        />

        {pending.length > 0 && (
          <Card>
            <Table size="small">
              <TableBody>
                {pending.map((p) => (
                  <TableRow key={p.jobId}>
                    <TableCell sx={{ width: "30%" }}>
                      {versionName.get(p.strategyVersionId) ?? "Backtest"}
                    </TableCell>
                    <TableCell>
                      {day(p.range.start)} to {day(p.range.end)}
                    </TableCell>
                    <TableCell sx={{ width: "40%" }}>
                      {p.status === "failed" ? (
                        <Alert severity="error" sx={{ py: 0 }}>
                          Failed: {p.error}
                        </Alert>
                      ) : (
                        <>
                          <LinearProgress
                            variant={p.status === "queued" ? "indeterminate" : "determinate"}
                            value={p.percent}
                          />
                          <Typography variant="caption" color="text.secondary">
                            {p.status === "queued"
                              ? "Waiting for the worker"
                              : `${p.message} · ${Math.round(p.percent)}%`}
                          </Typography>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}

        {runs.length === 0 ? (
          <Alert severity="info">
            No backtests yet. Open <TextLink href="/strategies">Strategies</TextLink>, pick an
            example and press “Save and run backtest”.
          </Alert>
        ) : (
          <Card>
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell rowSpan={2}>Run</TableCell>
                    <TableCell rowSpan={2}>Strategy</TableCell>
                    <TableCell rowSpan={2}>Dates</TableCell>
                    <TableCell rowSpan={2}>Verdict</TableCell>
                    <TableCell
                      align="center"
                      colSpan={3}
                      sx={{ borderLeft: 1, borderColor: "divider" }}
                    >
                      <Term k="outOfSample">Test period</Term>
                    </TableCell>
                    <TableCell
                      rowSpan={2}
                      align="right"
                      sx={{ borderLeft: 1, borderColor: "divider" }}
                    >
                      <Term k="tradeCount">Trades</Term>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell align="right" sx={{ borderLeft: 1, borderColor: "divider" }}>
                      <Term k="cagr">Per year</Term>
                    </TableCell>
                    <TableCell align="right">
                      <Term k="benchmark">Benchmark</Term>
                    </TableCell>
                    <TableCell align="right">
                      <Term k="maxDrawdown">Worst drop</Term>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {runs.map((r) => {
                    const oos = r.metrics?.outOfSample;
                    const boos = r.benchmark?.metrics.outOfSample;
                    const v = r.verdict ? VERDICT_CHIP[r.verdict.level] : null;
                    return (
                      <TableRow key={r.id} hover>
                        <TableCell>
                          <TextLink href={`/runs/${r.id}`}>{day(r.createdAt)}</TextLink>
                        </TableCell>
                        <TableCell>
                          <TextLink href={`/strategies/${r.strategyId}`} color="inherit">
                            {r.strategyName}
                          </TextLink>{" "}
                          <Typography component="span" variant="caption" color="text.secondary">
                            v{r.strategyVersion}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>
                          {r.range.start.slice(0, 4)}–{r.range.end.slice(0, 4)}
                        </TableCell>
                        <TableCell>
                          {v && (
                            <Chip size="small" label={v.label} color={v.color} variant="outlined" />
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ borderLeft: 1, borderColor: "divider" }}>
                          {pct(oos?.cagr)}
                        </TableCell>
                        <TableCell align="right" sx={{ color: "text.secondary" }}>
                          {pct(boos?.cagr)}
                        </TableCell>
                        <TableCell align="right">{pct(oos?.maxDrawdown)}</TableCell>
                        <TableCell align="right" sx={{ borderLeft: 1, borderColor: "divider" }}>
                          {r.metrics?.full.tradeCount ?? "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          </Card>
        )}
      </Stack>
    </AppShell>
  );
}
