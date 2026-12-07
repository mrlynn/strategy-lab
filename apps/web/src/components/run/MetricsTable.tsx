import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  METRIC_GLOSSARY,
  METRIC_RANGES,
  rateMetric,
  type MetricKey,
  type PeriodMetrics,
  type Rating,
  type RunMetrics,
} from "@strategy-lab/shared";
import { Term } from "@/components/Term";
import { fixed, int, pct } from "@/lib/format";

const ROWS: { key: MetricKey; fmt: (v: number | null) => string; tradeOnly?: boolean }[] = [
  { key: "cagr", fmt: (v) => pct(v) },
  { key: "totalReturn", fmt: (v) => pct(v) },
  { key: "maxDrawdown", fmt: (v) => pct(v) },
  { key: "longestDrawdownDays", fmt: (v) => (v == null ? "—" : `${int(v)} days`) },
  { key: "sharpe", fmt: (v) => fixed(v) },
  { key: "sortino", fmt: (v) => fixed(v) },
  { key: "tradeCount", fmt: (v) => int(v), tradeOnly: true },
  { key: "winRate", fmt: (v) => pct(v, 0), tradeOnly: true },
  { key: "profitFactor", fmt: (v) => fixed(v), tradeOnly: true },
  { key: "avgWin", fmt: (v) => pct(v), tradeOnly: true },
  { key: "avgLoss", fmt: (v) => pct(v), tradeOnly: true },
  { key: "exposure", fmt: (v) => pct(v, 0) },
];

const DOT: Record<Rating, string> = { good: "success.main", ok: "warning.main", bad: "error.main" };
const DOT_LABEL: Record<Rating, string> = { good: "good", ok: "so-so", bad: "weak" };

function Cell({
  m,
  row,
  muted,
}: {
  m: RunMetrics | null;
  row: (typeof ROWS)[number];
  muted?: boolean;
}) {
  if (!m) return <TableCell align="right">—</TableCell>;
  if (muted && row.tradeOnly)
    return (
      <TableCell align="right" sx={{ color: "text.disabled" }}>
        n/a
      </TableCell>
    );
  const v = m[row.key] as number | null;
  const rating = rateMetric(row.key, v);
  return (
    <TableCell
      align="right"
      sx={{ whiteSpace: "nowrap", color: muted ? "text.secondary" : undefined }}
    >
      {row.fmt(v)}
      {rating && !muted && (
        <Box
          component="span"
          title={DOT_LABEL[rating]}
          aria-label={DOT_LABEL[rating]}
          sx={{
            display: "inline-block",
            width: 8,
            height: 8,
            borderRadius: "50%",
            bgcolor: DOT[rating],
            ml: 1,
            verticalAlign: "middle",
          }}
        />
      )}
    </TableCell>
  );
}

/**
 * Every metric for the training and test periods, next to simply holding the
 * benchmark over the same days. Each row says what the number means and what
 * a good value looks like.
 */
export function MetricsTable({
  metrics,
  benchmark,
}: {
  metrics: PeriodMetrics;
  benchmark: { symbol: string; metrics: PeriodMetrics };
}) {
  const b = benchmark.symbol;
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell rowSpan={2}>Measure</TableCell>
            <TableCell align="center" colSpan={2} sx={{ borderLeft: 1, borderColor: "divider" }}>
              <Term k="inSample">Training period</Term>
            </TableCell>
            <TableCell align="center" colSpan={2} sx={{ borderLeft: 1, borderColor: "divider" }}>
              <Term k="outOfSample">Test period</Term> (the honest one)
            </TableCell>
            <TableCell rowSpan={2} sx={{ borderLeft: 1, borderColor: "divider" }}>
              What&apos;s good?
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell align="right" sx={{ borderLeft: 1, borderColor: "divider" }}>
              Strategy
            </TableCell>
            <TableCell align="right">Holding {b}</TableCell>
            <TableCell align="right" sx={{ borderLeft: 1, borderColor: "divider" }}>
              Strategy
            </TableCell>
            <TableCell align="right">Holding {b}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {ROWS.map((row) => (
            <TableRow key={row.key} hover>
              <TableCell sx={{ minWidth: 220 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  <Term k={row.key} />
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {METRIC_GLOSSARY[row.key].short}
                </Typography>
              </TableCell>
              <Cell m={metrics.inSample} row={row} />
              <Cell m={benchmark.metrics.inSample} row={row} muted />
              <Cell m={metrics.outOfSample} row={row} />
              <Cell m={benchmark.metrics.outOfSample} row={row} muted />
              <TableCell sx={{ minWidth: 220 }}>
                <Typography variant="caption">{METRIC_RANGES[row.key]}</Typography>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        Dots are rough rules of thumb: green good, amber so-so, red weak. Hover any underlined word
        for a longer explanation.
      </Typography>
    </Box>
  );
}
