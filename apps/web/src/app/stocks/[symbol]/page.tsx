import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardActions from "@mui/material/CardActions";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  backtestRunsCollection,
  getMyStock,
  listStrategies,
  readyMyStockSymbols,
} from "@strategy-lab/db";
import { STOCK_RULES, bbands, rsi, sma } from "@strategy-lab/engine";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LinkButton, TextLink } from "@/components/links";
import { StockExplorer, type ExplorerData } from "@/components/stocks/StockExplorer";
import { TryRuleButton } from "@/components/stocks/TryRuleButton";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { COMPARE_FUNDS, alignCloses, loadAdjusted, round2, round2OrNull } from "@/lib/prices";
import { day, money, pct, signedPct } from "@/lib/format";

export const dynamic = "force-dynamic";

interface HoldingStats {
  first: string;
  last: string;
  lastClose: number;
  totalReturn: number;
  cagr: number | null;
  maxDrawdown: number;
  ddPeak: string;
  ddTrough: string;
  fromHigh: number;
  highDate: string;
  above200: boolean | null;
}

/** What simply holding the stock did, using adjusted prices (dividends reinvested). */
function holdingStats(dates: string[], adj: number[], raw: number[], avg: (number | null)[]) {
  const n = adj.length;
  let peak = adj[0]!;
  let peakDate = dates[0]!;
  let maxDd = 0;
  let ddPeak = dates[0]!;
  let ddTrough = dates[0]!;
  for (let i = 0; i < n; i++) {
    if (adj[i]! > peak) {
      peak = adj[i]!;
      peakDate = dates[i]!;
    }
    const dd = adj[i]! / peak - 1;
    if (dd < maxDd) {
      maxDd = dd;
      ddPeak = peakDate;
      ddTrough = dates[i]!;
    }
  }
  const years = n / 252;
  const total = adj[n - 1]! / adj[0]! - 1;
  const lastAvg = avg[n - 1];
  const stats: HoldingStats = {
    first: dates[0]!,
    last: dates[n - 1]!,
    lastClose: raw[n - 1]!,
    totalReturn: total,
    cagr: years >= 1 ? (1 + total) ** (1 / years) - 1 : null,
    maxDrawdown: maxDd,
    ddPeak,
    ddTrough,
    fromHigh: adj[n - 1]! / peak - 1,
    highDate: peakDate,
    above200: lastAvg == null ? null : adj[n - 1]! > lastAvg,
  };
  return stats;
}

export default async function StockPage({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  const db = getDb();
  const stock = await getMyStock(db, symbol);
  if (!stock) notFound();

  if (stock.status !== "ready") {
    return (
      <AppShell>
        <Stack spacing={2}>
          <Typography variant="h1">{symbol}</Typography>
          <Alert severity="info">
            {symbol}&apos;s prices aren&apos;t ready yet ({stock.status}).{" "}
            <TextLink href="/stocks">Back to My stocks</TextLink>
          </Alert>
        </Stack>
      </AppShell>
    );
  }

  const others = (await readyMyStockSymbols(db)).filter((s) => s !== symbol);
  const [adjusted, strategies, runs] = await Promise.all([
    loadAdjusted([symbol, ...COMPARE_FUNDS.map((f) => f.symbol), ...others]),
    listStrategies(db),
    backtestRunsCollection(db)
      .find(
        { "benchmark.symbol": symbol, status: "complete" },
        { projection: { equity: 0, notes: 0 } },
      )
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray(),
  ]);
  const series = adjusted.get(symbol);
  if (!series) notFound();
  const closes = series.adj.c;
  const avg = sma(closes, 200);
  const stats = holdingStats(series.dates, closes, series.raw.c, avg);
  const bands = bbands(closes, 20, 2);
  const explorer: ExplorerData = {
    symbol,
    dates: series.dates,
    close: closes.map(round2),
    sma50: sma(closes, 50).map(round2OrNull),
    sma200: avg.map(round2OrNull),
    bbUpper: bands.upper.map(round2OrNull),
    bbLower: bands.lower.map(round2OrNull),
    rsi14: rsi(closes, 14).map((v) => (v == null ? null : Math.round(v * 10) / 10)),
    compare: [
      ...COMPARE_FUNDS.filter((f) => adjusted.has(f.symbol) && f.symbol !== symbol),
      ...others
        .filter((s) => adjusted.has(s))
        .map((s) => ({ symbol: s, label: s, group: "My other stocks" })),
    ].map((c) => ({ ...c, closes: alignCloses(adjusted.get(c.symbol)!, series.dates) })),
  };
  const names = new Map(strategies.map((s) => [s._id.toHexString(), s.name]));

  return (
    <AppShell>
      <Stack spacing={3}>
        <div>
          <Typography variant="h1">{symbol}</Typography>
          <Typography color="text.secondary">
            {stock.name}
            {stock.exchange ? ` · ${stock.exchange}` : ""} · last close {money(stats.lastClose)} on{" "}
            {day(stats.last)}
          </Typography>
        </div>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              If you had simply held it since {day(stats.first)}
            </Typography>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              {[
                {
                  label: <Term k="totalReturn">Total return</Term>,
                  value: signedPct(stats.totalReturn, 0),
                },
                { label: <Term k="cagr">Per year (CAGR)</Term>, value: signedPct(stats.cagr) },
                {
                  label: <Term k="maxDrawdown">Worst drop</Term>,
                  value: pct(stats.maxDrawdown),
                  sub: `${day(stats.ddPeak)} to ${day(stats.ddTrough)}`,
                },
                {
                  label: "Below its high",
                  value: stats.fromHigh > -0.0005 ? "At its high" : pct(stats.fromHigh),
                  sub: `High: ${day(stats.highDate)}`,
                },
              ].map((m, i) => (
                <Grid key={i} size={{ xs: 6, md: 3 }}>
                  <Typography variant="body2" color="text.secondary">
                    {m.label}
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 600 }}>
                    {m.value}
                  </Typography>
                  {m.sub && (
                    <Typography variant="caption" color="text.secondary">
                      {m.sub}
                    </Typography>
                  )}
                </Grid>
              ))}
            </Grid>
            <Typography variant="body2" color="text.secondary">
              Returns count dividends as reinvested.
              {stats.above200 == null
                ? ""
                : ` Today the price is ${stats.above200 ? "above" : "below"} its 200-day average.`}
            </Typography>
          </CardContent>
        </Card>

        <StockExplorer data={explorer} />

        <Stack spacing={1}>
          <Typography variant="h2">Try a rule on {symbol}</Typography>
          <Typography variant="body2" color="text.secondary">
            Each rule runs on {symbol} alone over all the stored history, with trading costs, and is
            compared with just holding {symbol} the whole time. “Run it” saves the rule as a
            strategy and opens the result; “Change it first” opens it in the editor.
          </Typography>
        </Stack>
        <Grid container spacing={2}>
          {STOCK_RULES.map((r) => (
            <Grid key={r.id} size={{ xs: 12, md: 4 }}>
              <Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
                <CardContent sx={{ flexGrow: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    {r.name}
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    {r.tagline}
                  </Typography>
                </CardContent>
                <CardActions sx={{ px: 2, pb: 2, alignItems: "flex-start" }}>
                  <TryRuleButton ruleId={r.id} symbol={symbol} />
                  <LinkButton
                    href={`/strategies/new?rule=${r.id}&symbol=${encodeURIComponent(symbol)}`}
                  >
                    Change it first
                  </LinkButton>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>

        {runs.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Rules you&apos;ve tried on {symbol}
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Strategy</TableCell>
                    <TableCell>Run</TableCell>
                    <TableCell align="right">Per year</TableCell>
                    <TableCell align="right">Holding, per year</TableCell>
                    <TableCell align="right">Worst drop</TableCell>
                    <TableCell align="right">Holding, worst drop</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r._id.toHexString()} hover>
                      <TableCell>
                        <TextLink href={`/runs/${r._id.toHexString()}`}>
                          {names.get(r.strategyId.toHexString()) ?? "(deleted strategy)"} v
                          {r.strategyVersion}
                        </TextLink>
                      </TableCell>
                      <TableCell>{day(r.createdAt.toISOString())}</TableCell>
                      <TableCell align="right">{signedPct(r.metrics?.full.cagr)}</TableCell>
                      <TableCell align="right">
                        {signedPct(r.benchmark?.metrics.full.cagr)}
                      </TableCell>
                      <TableCell align="right">{pct(r.metrics?.full.maxDrawdown)}</TableCell>
                      <TableCell align="right">
                        {pct(r.benchmark?.metrics.full.maxDrawdown)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <Alert severity="warning" variant="outlined">
          One stock&apos;s history is a small sample: a few big news days can decide the whole
          result. These runs show what a rule would have done, not what you should do next.
        </Alert>
      </Stack>
    </AppShell>
  );
}
