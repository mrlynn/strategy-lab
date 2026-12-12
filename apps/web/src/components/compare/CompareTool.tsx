"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { GrowthChart } from "@/components/stocks/GrowthChart";
import { RangePicker } from "@/components/stocks/RangePicker";
import { Term } from "@/components/Term";
import { TextLink, TickerLink } from "@/components/links";
import { fixed, pct, signedPct } from "@/lib/format";
import { rangeStartIndex, type RangeId } from "@/lib/growth";
import { annualVol, dailyMoves, relation, underwater } from "@/lib/risk";

export interface CompareToolData {
  dates: string[];
  /** Total-return closes aligned to dates. */
  lines: { symbol: string; label: string; closes: (number | null)[] }[];
  /** SPY on the same dates, for beta, even when it isn't one of the lines. */
  spy: (number | null)[] | null;
  /** Tickers asked for that have no stored prices yet. */
  missing: string[];
}

/** Blue for moving together, red for moving apart, faint near zero. */
function corrColor(c: number | null) {
  if (c == null) return undefined;
  const a = Math.min(1, Math.abs(c)) * 0.55;
  return c >= 0 ? `rgba(79,195,247,${a})` : `rgba(239,83,80,${a})`;
}

/** Any tickers side by side: growth, risk, and how they move together. */
export function CompareTool({ data, symbols }: { data: CompareToolData; symbols: string[] }) {
  const router = useRouter();
  const [range, setRange] = useState<RangeId>("3y");
  const [input, setInput] = useState("");
  const from = rangeStartIndex(data.dates, range);

  const go = (list: string[]) =>
    router.push(`/compare?symbols=${encodeURIComponent([...new Set(list)].join(","))}`);
  const add = () => {
    const extra = input
      .toUpperCase()
      .split(/[\s,]+/)
      .filter((s) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(s));
    if (extra.length) go([...symbols, ...extra].slice(0, 10));
    setInput("");
  };

  const stats = useMemo(() => {
    const spyMoves = data.spy ? dailyMoves(data.spy).slice(from) : null;
    return data.lines.map((l) => {
      const moves = dailyMoves(l.closes).slice(from);
      const dd = underwater(l.closes, from).filter((v): v is number => v != null);
      const rel = spyMoves ? relation(moves, spyMoves) : null;
      const avgDd = dd.length ? dd.reduce((a, b) => a + b, 0) / dd.length : null;
      return {
        ...l,
        moves,
        vol: annualVol(moves),
        beta: rel?.beta ?? null,
        corrSpy: rel?.correlation ?? null,
        avgBelow: avgDd,
        atHigh: dd.length ? dd.filter((v) => v > -0.005).length / dd.length : null,
      };
    });
  }, [data, from]);

  const matrix = stats.map((a) => stats.map((b) => relation(a.moves, b.moves).correlation));

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center", mb: 2 }}>
            {symbols.map((s) => (
              <Chip
                key={s}
                label={s}
                color={data.missing.includes(s) ? "default" : "primary"}
                onDelete={() => go(symbols.filter((x) => x !== s))}
              />
            ))}
            <TextField
              size="small"
              placeholder="Add tickers, e.g. MSFT, KO"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              sx={{ width: 240 }}
            />
            <Button onClick={add} disabled={!input.trim()}>
              Add
            </Button>
          </Stack>
          {data.missing.length > 0 && (
            <Alert severity="info" sx={{ mb: 2 }}>
              No prices stored yet for{" "}
              {data.missing.map((s, i) => (
                <span key={s}>
                  {i > 0 && ", "}
                  <TextLink href={`/stocks/${s}`}>{s}</TextLink>
                </span>
              ))}
              . Open its page once to download its history (under a minute), then come back.
            </Alert>
          )}
          <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap", mb: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Show the last
            </Typography>
            <RangePicker value={range} onChange={setRange} />
          </Stack>
          <Typography variant="h2" gutterBottom>
            Growth
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            How much each rose or fell, in percent, since the first day shown. Dividends count as
            reinvested.
          </Typography>
          {data.lines.length ? (
            <GrowthChart dates={data.dates} lines={data.lines} from={from} height={380} />
          ) : (
            <Typography color="text.secondary">Add a ticker to start.</Typography>
          )}
        </CardContent>
      </Card>

      {stats.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              The ride
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Two stocks can end up with the same return and feel completely different to own. These
              describe the same stretch as the chart above.
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Ticker</TableCell>
                  <TableCell align="right">
                    <Term k="volatility">Volatility</Term>
                  </TableCell>
                  <TableCell align="right">
                    <Term k="beta">Beta</Term>
                  </TableCell>
                  <TableCell align="right">
                    <Term k="correlation">Moves with S&amp;P 500</Term>
                  </TableCell>
                  <TableCell align="right">Average distance below its high</TableCell>
                  <TableCell align="right">Days at a new high</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {stats.map((s) => (
                  <TableRow key={s.symbol}>
                    <TableCell sx={{ fontWeight: 600 }}>{s.label}</TableCell>
                    <TableCell align="right">{pct(s.vol, 0)}</TableCell>
                    <TableCell align="right">{fixed(s.beta)}</TableCell>
                    <TableCell align="right">{fixed(s.corrSpy)}</TableCell>
                    <TableCell align="right">{signedPct(s.avgBelow, 0)}</TableCell>
                    <TableCell align="right">{pct(s.atHigh, 0)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {stats.length > 1 && (
        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Do they move together?
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              <Term k="correlation">Correlation</Term> of their daily moves, from −1 to 1. Deep blue
              pairs rise and fall together, so owning both spreads your risk less than it seems.
              Pale or red pairs balance each other out, which is what diversification means.
            </Typography>
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small" sx={{ width: "auto" }}>
                <TableHead>
                  <TableRow>
                    <TableCell />
                    {stats.map((s) => (
                      <TableCell key={s.symbol} align="center" sx={{ fontWeight: 600 }}>
                        {s.symbol}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {stats.map((a, i) => (
                    <TableRow key={a.symbol}>
                      <TableCell sx={{ fontWeight: 600 }}>
                        <TickerLink symbol={a.symbol} />
                      </TableCell>
                      {stats.map((b, j) => (
                        <Tooltip
                          key={b.symbol}
                          title={
                            i === j
                              ? "Itself"
                              : `${a.symbol} and ${b.symbol}: ${fixed(matrix[i]![j])}`
                          }
                        >
                          <TableCell
                            align="center"
                            sx={{
                              bgcolor: i === j ? "action.hover" : corrColor(matrix[i]![j]!),
                              minWidth: 64,
                            }}
                          >
                            {i === j ? "—" : fixed(matrix[i]![j])}
                          </TableCell>
                        </Tooltip>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
