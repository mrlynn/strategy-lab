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
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import {
  backtestRunsCollection,
  enqueueJob,
  getMyStock,
  getStockProfile,
  getSymbolInfo,
  jobsCollection,
  listAlerts,
  listNotes,
  listStrategies,
  readyMyStockSymbols,
} from "@strategy-lab/db";
import { STOCK_RULES, computeStockStats, sma } from "@strategy-lab/engine";
import { parseTickers, positionOf, sharesText, sp500Member } from "@strategy-lab/shared";
import { SignedMoney } from "@/components/holdings/PortfolioSummary";
import { loadPortfolio } from "@/lib/holdings";
import { loadAwards } from "@/lib/rsu";
import { AwardCard } from "@/components/holdings/AwardCard";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AskAiCard } from "@/components/assistant/AskAiCard";
import { LinkButton, TextLink } from "@/components/links";
import { StockExplorer, type ExplorerData } from "@/components/stocks/StockExplorer";
import { StockResearch } from "@/components/stocks/StockResearch";
import { buildChartData } from "@/lib/chart-data";
import { TryRuleButton } from "@/components/stocks/TryRuleButton";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { AddToMyStocksButton } from "@/components/research/AddToMyStocksButton";
import { LookUpAgainButton } from "@/components/research/LookUpAgainButton";
import { KeyFacts, PastYear } from "@/components/research/StockFacts";
import { StockSearch } from "@/components/research/StockSearch";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { COMPARE_FUNDS, alignCloses, loadAdjusted, round2 } from "@/lib/prices";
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

const todayUtc = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** Shown while the worker fetches a ticker nobody has looked at before. */
async function LookUpView({ symbol }: { symbol: string }) {
  const db = getDb();
  const [profile, job] = await Promise.all([
    getStockProfile(db, symbol),
    jobsCollection(db).findOne(
      { type: "look-up-stock", "payload.symbol": symbol },
      { sort: { createdAt: -1 } },
    ),
  ]);
  if (!job && !profile?.notFound)
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${todayUtc()}`, maxAttempts: 1 },
    );
  const working =
    !profile?.notFound && (!job || job.status === "queued" || job.status === "running");
  return (
    <AppShell>
      <AutoRefresh active={working} />
      <Stack spacing={3} sx={{ maxWidth: 720 }}>
        <Typography variant="h1">{symbol}</Typography>
        {profile?.notFound ? (
          <>
            <Alert severity="warning">
              Couldn&apos;t find {symbol}. {profile.error}
            </Alert>
            <StockSearch autoFocus />
          </>
        ) : working ? (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Getting {symbol}&apos;s prices
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                The first look at a stock downloads its daily prices back to 2016. It usually takes
                under a minute; this page fills in by itself.
                {job?.status === "queued" && " Waiting for the worker (is npm run dev running?)."}
              </Typography>
              <LinearProgress
                variant={job?.progress ? "determinate" : "indeterminate"}
                value={job?.progress?.percent ?? 0}
              />
              {job?.progress?.message && (
                <Typography variant="caption" color="text.secondary">
                  {job.progress.message}
                </Typography>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <Alert severity="error">
              Couldn&apos;t get {symbol}&apos;s prices.{" "}
              {job?.error ?? profile?.error ?? "Alpaca returned no daily prices for it."}
            </Alert>
            <Box>
              <LookUpAgainButton symbol={symbol} />
            </Box>
          </>
        )}
      </Stack>
    </AppShell>
  );
}

export default async function StockPage({ params }: { params: Promise<{ symbol: string }> }) {
  const raw = decodeURIComponent((await params).symbol);
  const parsed = parseTickers(raw).symbols;
  if (parsed.length !== 1) notFound();
  const symbol = parsed[0]!;
  const db = getDb();
  const stock = await getMyStock(db, symbol);

  if (stock && (stock.status === "checking" || stock.status === "downloading")) {
    return (
      <AppShell>
        <AutoRefresh active />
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
  const [adjusted, strategies, runs, profile, dirInfo, notes, alerts, pf, awards] =
    await Promise.all([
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
      getStockProfile(db, symbol),
      getSymbolInfo(db, symbol),
      listNotes(db, symbol),
      listAlerts(db, symbol),
      loadPortfolio(),
      loadAwards(symbol),
    ]);
  const series = adjusted.get(symbol);
  const pos = positionOf(pf, symbol);
  if (!series) return <LookUpView symbol={symbol} />;

  // Tickers outside the evening refresh get topped up when someone looks at them.
  const onList = stock?.status === "ready";
  if (!onList && daysBetween(series.dates.at(-1)!, todayUtc()) > 4)
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${todayUtc()}`, maxAttempts: 1 },
    );

  const member = sp500Member(symbol);
  const name = stock?.name ?? profile?.name ?? dirInfo?.name ?? member?.name;
  const exchange = stock?.exchange ?? profile?.exchange ?? dirInfo?.exchange;
  const research = computeStockStats(series, adjusted.get("SPY"));
  const closes = series.adj.c;
  const avg = sma(closes, 200);
  const stats = holdingStats(series.dates, closes, series.raw.c, avg);
  const chartData = buildChartData(series, adjusted.get("SPY"));
  const explorer: ExplorerData = {
    symbol,
    dates: series.dates,
    close: closes.map(round2),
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
        <Stack direction="row" sx={{ alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h1">{symbol}</Typography>
            <Typography color="text.secondary">
              {name ?? symbol}
              {exchange ? ` · ${exchange}` : ""} · last close {money(stats.lastClose)} on{" "}
              {day(stats.last)}
            </Typography>
            <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap" }}>
              {member && <Chip size="small" label="S&P 500" />}
              {member && <Chip size="small" variant="outlined" label={member.sector} />}
            </Stack>
          </Box>
          <AddToMyStocksButton symbol={symbol} onList={Boolean(stock)} />
        </Stack>

        {!stock && (
          <Typography variant="body2" color="text.secondary">
            Research only: nothing here is a recommendation. Add it to My stocks to get its daily
            rule signals on the Today page and keep its prices fresh every evening.
          </Typography>
        )}

        {research && (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <KeyFacts
                member={member}
                {...(name ? { name } : {})}
                {...(exchange ? { exchange } : {})}
                {...(profile?.description ? { description: profile.description } : {})}
                firstDate={series.dates[0]!}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 8 }}>
              <PastYear s={research} symbol={symbol} />
            </Grid>
          </Grid>
        )}

        {pos && (
          <Card sx={{ borderLeft: 4, borderColor: "primary.main" }}>
            <CardContent>
              <Stack direction="row" sx={{ alignItems: "center", mb: 1 }}>
                <Typography variant="h2" sx={{ flexGrow: 1 }}>
                  Your {symbol}
                </Typography>
                <LinkButton size="small" href="/holdings">
                  Edit
                </LinkButton>
              </Stack>
              <Grid container spacing={2}>
                {[
                  { label: "Shares", value: sharesText(pos.shares) },
                  {
                    label: <Term k="costBasis">Paid (each, average)</Term>,
                    value: money(pos.costPerShare),
                    sub: pos.cost != null ? `${money(pos.cost, 0)} in total` : "Not known",
                  },
                  {
                    label: <Term k="marketValue">Worth now</Term>,
                    value: money(pos.value, 0),
                    sub: pos.weight != null ? `${pct(pos.weight, 0)} of what you own` : undefined,
                  },
                  {
                    label: <Term k="unrealizedGain">Gain since you bought</Term>,
                    value: <SignedMoney value={pos.gain} />,
                    sub: pos.gainPct != null ? signedPct(pos.gainPct) : undefined,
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
              {pos.accounts.length > 1 && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Across {pos.accounts.join(" and ")}.
                </Typography>
              )}
            </CardContent>
          </Card>
        )}

        {awards.grants.map((v) => (
          <Stack key={v.grant.id} spacing={0.5}>
            <AwardCard view={v} today={awards.today} compact />
            <Typography variant="body2" sx={{ textAlign: "right" }}>
              <TextLink href="/holdings/awards">Vesting schedule and what-ifs</TextLink>
            </Typography>
          </Stack>
        ))}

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

        <AskAiCard symbol={symbol} />

        <StockResearch
          data={chartData}
          owned={
            pos ? { shares: pos.shares, costPerShare: pos.costPerShare, value: pos.value } : null
          }
          notes={notes.map((n) => ({ id: n._id.toHexString(), date: n.date, text: n.text }))}
          alerts={alerts.map((a) => ({
            id: a._id.toHexString(),
            symbol: a.symbol,
            direction: a.direction,
            price: a.price,
            status: a.status,
            createdAt: a.createdAt.toISOString(),
            ...(a.note ? { note: a.note } : {}),
            ...(a.triggeredDate ? { triggeredDate: a.triggeredDate } : {}),
            ...(a.triggeredClose != null ? { triggeredClose: a.triggeredClose } : {}),
          }))}
        />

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
