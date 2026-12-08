import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import { getMyStock, getStockProfile, getSymbolInfo } from "@strategy-lab/db";
import { parseTickers, sharesText, sp500Member } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { AskAiCard } from "@/components/assistant/AskAiCard";
import { LinkButton, TextLink } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { BuyCheckForm } from "@/components/research/BuyCheckForm";
import { LookUpView, refreshIfStale } from "@/components/research/LookUpView";
import { OutcomeBars, RangeMarker } from "@/components/research/OutcomeBars";
import { Term } from "@/components/Term";
import { loadBuyCheck, type BuyCheckView } from "@/lib/buy-check";
import type { Note } from "@/lib/buy-check-notes";
import { getDb } from "@/lib/db";
import { ETF_NAMES, day, money, pct, signedPct } from "@/lib/format";

export const dynamic = "force-dynamic";

const DEFAULT_AMOUNT = 1000;

function Stat({
  label,
  value,
  sub,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
      {sub && (
        <Typography variant="caption" color="text.secondary" component="div">
          {sub}
        </Typography>
      )}
    </Box>
  );
}

function Notes({ notes }: { notes: Note[] }) {
  return (
    <Stack spacing={1.25}>
      {notes.map((n, i) => (
        <Stack key={i} direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
          {n.tone === "heads-up" ? (
            <WarningAmberOutlined fontSize="small" color="warning" sx={{ mt: 0.25 }} />
          ) : (
            <InfoOutlined fontSize="small" color="action" sx={{ mt: 0.25 }} />
          )}
          <Typography variant="body2">{n.text}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function rsiWords(r: number | null): string {
  if (r == null) return "";
  if (r >= 70) return "Mostly up days lately (often called overbought)";
  if (r <= 30) return "Mostly down days lately (often called oversold)";
  return "A normal mix of up and down days";
}

function moveWords(c: number): string {
  if (c >= 0.7) return "Usually moves with it";
  if (c >= 0.4) return "Often moves with it";
  if (c >= 0) return "Mostly its own path";
  return "Tends to move the other way";
}

function rankWords(rank: number | null, what: string): string | undefined {
  if (rank == null) return undefined;
  const p = Math.round(rank * 100);
  if (p >= 50) return `Higher than on ${p}% of past days ${what}`;
  return `Lower than on ${100 - p}% of past days ${what}`;
}

function CheckResult({ v, name }: { v: BuyCheckView; name: string | undefined }) {
  const { check: b, amount, fit } = v;
  const s = b.situation;
  const sym = b.symbol;
  const sim = b.similar;
  const vs = b.versus;
  const dollars = (r: number | null | undefined) => (r == null ? "—" : money(amount * (1 + r), 0));
  const volRatio = s.vol1y != null && s.spyVol1y ? s.vol1y / s.spyVol1y : null;

  return (
    <>
      <Stack direction="row" sx={{ alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h2">
            {money(amount, 0)} of {sym}
            {name ? ` · ${name}` : ""}
          </Typography>
          <Typography color="text.secondary">
            At the last close ({money(s.close)} on {day(s.asOf)}) that buys about{" "}
            {sharesText(Math.round(v.shares * 100) / 100)} shares. Prices back to {day(b.firstDate)}
            .
          </Typography>
        </Box>
        <LinkButton href={`/stocks/${encodeURIComponent(sym)}`}>Full {sym} page</LinkButton>
      </Stack>

      <Card sx={{ borderLeft: 4, borderColor: "primary.main" }}>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            The short version
          </Typography>
          <Notes notes={[...v.summary, ...v.fitSummary]} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            These are facts about the past, not a forecast and not a yes or no. The sections below
            show where each one comes from.
          </Typography>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Where today&apos;s price sits
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Is the price high or low compared with its own past? None of these say whether it will
            go up next; they say whether you&apos;d be buying after a big run, after a slide, or in
            an ordinary spot.
          </Typography>
          {s.rangePos1y != null && s.low1y != null && s.high1y != null && (
            <Box sx={{ mb: 3, maxWidth: 640 }}>
              <RangeMarker low={s.low1y} high={s.high1y} pos={s.rangePos1y} close={s.close} />
            </Box>
          )}
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label={<Term k="week52High">Below its 1-year high</Term>}
                value={
                  s.fromHigh1y == null
                    ? "—"
                    : s.fromHigh1y > -0.005
                      ? "At its high"
                      : pct(-s.fromHigh1y, 0)
                }
                sub={s.high1yDate ? `High on ${day(s.high1yDate)}` : "Needs a year of prices"}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label={<Term k="trend200">Vs its 200-day average</Term>}
                value={
                  s.vs200 == null
                    ? "—"
                    : `${pct(Math.abs(s.vs200), 0)} ${s.vs200 >= 0 ? "above" : "below"}`
                }
                sub={rankWords(s.vs200Rank, "") ?? "Needs 200 days of prices"}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label={<Term k="rsi">RSI (last 2 weeks)</Term>}
                value={s.rsi14 == null ? "—" : Math.round(s.rsi14)}
                sub={rsiWords(s.rsi14)}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label={<Term k="volatility">How much it swings</Term>}
                value={s.vol1y == null ? "—" : `${pct(s.vol1y, 0)} a year`}
                sub={
                  volRatio != null
                    ? `${volRatio.toFixed(1)}× the S&P 500 (${pct(s.spyVol1y, 0)})`
                    : undefined
                }
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat label="Last month" value={signedPct(s.change.m1, 0)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label="Last 3 months"
                value={signedPct(s.change.m3, 0)}
                sub={
                  s.m3Rank == null
                    ? undefined
                    : `Better than ${pct(s.m3Rank, 0)} of earlier 3-month stretches`
                }
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat label="Last year" value={signedPct(s.change.y1, 0)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Stat
                label="A typical day"
                value={s.typicalDay == null ? "—" : `±${pct(s.typicalDay, 1)}`}
                sub={
                  s.typicalDay == null
                    ? undefined
                    : `About ±${money(amount * s.typicalDay, 0)} on your ${money(amount, 0)}`
                }
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            What happened after <Term k="similarDays">days like today</Term>
          </Typography>
          {sim ? (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                The {sim.days.length} earlier days when {sym} was in the most similar spot: about as
                far from its 200-day average ({signedPct(s.vs200, 0)} now) and from its 1-year high,
                after a similar 3 months ({signedPct(s.change.m3, 0)} now). Here is what{" "}
                {money(amount, 0)} put in on those days became. The grey bar is the same thing from{" "}
                <i>any</i> day, so you can see whether days like today were better or worse than
                usual.
              </Typography>
              <Grid container spacing={4}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                    A year later
                  </Typography>
                  <OutcomeBars
                    amount={amount}
                    rows={[
                      { label: "After days like today", outcome: sim.after.y1, color: "primary" },
                      { label: "After any day", outcome: sim.anyDay.y1, color: "grey" },
                      ...(sim.spyY1.count
                        ? [
                            {
                              label: "The S&P 500, over those same years",
                              outcome: sim.spyY1,
                              color: "secondary" as const,
                            },
                          ]
                        : []),
                    ]}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                    Three and six months later
                  </Typography>
                  <OutcomeBars
                    amount={amount}
                    rows={[
                      {
                        label: "3 months, days like today",
                        outcome: sim.after.m3,
                        color: "primary",
                      },
                      { label: "3 months, any day", outcome: sim.anyDay.m3, color: "grey" },
                      {
                        label: "6 months, days like today",
                        outcome: sim.after.m6,
                        color: "primary",
                      },
                      { label: "6 months, any day", outcome: sim.anyDay.m6, color: "grey" },
                    ]}
                  />
                </Grid>
              </Grid>
              <Grid container spacing={2} sx={{ mt: 2 }}>
                <Grid size={{ xs: 12, md: 4 }}>
                  <Stat
                    label="Ended the year higher"
                    value={
                      sim.after.y1.upShare == null
                        ? "—"
                        : `${Math.round(sim.after.y1.upShare * sim.after.y1.count)} of ${sim.after.y1.count}`
                    }
                    sub={
                      sim.anyDay.y1.upShare != null
                        ? `From any day: ${pct(sim.anyDay.y1.upShare, 0)} of the time`
                        : undefined
                    }
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <Stat
                    label="Beat the S&P 500 that year"
                    value={sim.beatSpyShare == null ? "—" : pct(sim.beatSpyShare, 0)}
                    sub="Of the matched days with a full year after"
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <Stat
                    label="Lowest point within the year"
                    value={sim.dipY1.median == null ? "—" : signedPct(sim.dipY1.median, 0)}
                    sub={`The middle case: at some point ${money(amount, 0)} was down to ${dollars(sim.dipY1.median)}. Worst case: ${dollars(sim.dipY1.worst)}.`}
                  />
                </Grid>
              </Grid>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mt: 3, mb: 1 }}>
                The matched days
              </Typography>
              <TableContainer sx={{ maxHeight: 360 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Day</TableCell>
                      <TableCell align="right">Vs 200-day avg</TableCell>
                      <TableCell align="right">3 months before</TableCell>
                      <TableCell align="right">Below 1-yr high</TableCell>
                      <TableCell align="right">Next 3 months</TableCell>
                      <TableCell align="right">Next year</TableCell>
                      <TableCell align="right">S&amp;P 500 that year</TableCell>
                      <TableCell align="right">Lowest that year</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {[...sim.days]
                      .sort((a, z) => z.date.localeCompare(a.date))
                      .map((d) => (
                        <TableRow key={d.date} hover>
                          <TableCell>{day(d.date)}</TableCell>
                          <TableCell align="right">{signedPct(d.vs200, 0)}</TableCell>
                          <TableCell align="right">{signedPct(d.m3Before, 0)}</TableCell>
                          <TableCell align="right">
                            {d.fromHigh > -0.005 ? "At high" : pct(-d.fromHigh, 0)}
                          </TableCell>
                          <TableCell align="right">{signedPct(d.m3, 0)}</TableCell>
                          <TableCell align="right">
                            {d.y1 == null ? "Not yet" : signedPct(d.y1, 0)}
                          </TableCell>
                          <TableCell align="right">{signedPct(d.spyY1, 0)}</TableCell>
                          <TableCell align="right">{signedPct(d.worstDipY1, 0)}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
                Today for comparison: {signedPct(s.vs200, 0)} vs its 200-day average,{" "}
                {signedPct(s.change.m3, 0)} over 3 months,{" "}
                {s.fromHigh1y == null ? "—" : pct(-s.fromHigh1y, 0)} below its 1-year high. Matched
                days are at least a month apart. Recent days without a full year after them show
                “Not yet” and count only toward the 3 and 6 month results they have.
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {sym} has prices only since {day(b.firstDate)}. Finding earlier days like today needs
              about two and a half years: one to measure where the price sat, and enough after that
              to see what happened next. The other sections still work.
            </Typography>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Versus just buying the <Term k="sp500">S&amp;P 500</Term>
          </Typography>
          {sym === "SPY" ? (
            <Typography variant="body2" color="text.secondary">
              SPY <i>is</i> the S&amp;P 500 fund, so there&apos;s nothing to compare it with here.
            </Typography>
          ) : vs ? (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Every one-year stretch since {day(vs.from)} ({vs.windows.toLocaleString("en-US")} of
                them, one starting each trading day): what {money(amount, 0)} in {sym} became, next
                to {money(amount, 0)} in an S&amp;P 500 fund (SPY). Dividends count as reinvested.
              </Typography>
              <Box sx={{ maxWidth: 720 }}>
                <OutcomeBars
                  amount={amount}
                  rows={[
                    { label: `${sym}, after a year`, outcome: vs.stockY1, color: "primary" },
                    { label: "S&P 500, after a year", outcome: vs.spyY1, color: "secondary" },
                  ]}
                />
              </Box>
              <Table size="small" sx={{ mt: 3, maxWidth: 720 }}>
                <TableHead>
                  <TableRow>
                    <TableCell />
                    <TableCell align="right">{sym}</TableCell>
                    <TableCell align="right">S&amp;P 500</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[
                    ["Worst year", vs.stockY1.worst, vs.spyY1.worst],
                    ["1 in 10 years were worse than", vs.stockY1.p10, vs.spyY1.p10],
                    ["Middle year", vs.stockY1.median, vs.spyY1.median],
                    ["Best year", vs.stockY1.best, vs.spyY1.best],
                  ].map(([label, a, z]) => (
                    <TableRow key={label as string}>
                      <TableCell>{label}</TableCell>
                      <TableCell align="right">
                        {dollars(a as number | null)} ({signedPct(a as number | null, 0)})
                      </TableCell>
                      <TableCell align="right">
                        {dollars(z as number | null)} ({signedPct(z as number | null, 0)})
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell>Years that ended higher</TableCell>
                    <TableCell align="right">{pct(vs.stockY1.upShare, 0)}</TableCell>
                    <TableCell align="right">{pct(vs.spyY1.upShare, 0)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <Term k="maxDrawdown">Worst fall from a high</Term>
                    </TableCell>
                    <TableCell align="right">{pct(vs.stockMaxDrop, 0)}</TableCell>
                    <TableCell align="right">{pct(vs.spyMaxDrop, 0)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
              <Typography variant="body2" sx={{ mt: 2 }}>
                {sym} beat the S&amp;P 500 in <b>{pct(vs.beatShare, 0)}</b> of those one-year
                stretches.
                {vs.correlation != null &&
                  ` Day to day they moved together with a correlation of ${vs.correlation.toFixed(2)} (1 = always together, 0 = unrelated).`}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Needs two years of prices for both {sym} and the S&amp;P 500 fund (SPY).
            </Typography>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            How it fits with what you own
          </Typography>
          {!fit.hasHoldings && !fit.hasAwards ? (
            <Typography variant="body2" color="text.secondary">
              The lab doesn&apos;t know what you own yet.{" "}
              <TextLink href="/holdings/import">Import your E*TRADE positions</TextLink> to see how
              much of your money this would be and what it moves with.
            </Typography>
          ) : (
            <>
              <Grid container spacing={2.5} sx={{ mb: 3 }}>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="What you own now"
                    value={money(fit.invested, 0)}
                    sub={fit.cash > 0 ? `Plus ${money(fit.cash, 0)} cash` : "Not counting cash"}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={<Term k="portfolioWeight">{sym} after this buy</Term>}
                    value={fit.afterShare == null ? "—" : pct(fit.afterShare, 0)}
                    sub={
                      fit.existing
                        ? `You already have ${sharesText(fit.existing.shares)} shares (${money(fit.existing.value, 0)})`
                        : `You don't own ${sym} now`
                    }
                  />
                </Grid>
                {fit.awardShares > 0 && (
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat
                      label={<Term k="unvested">Unvested {sym} awards</Term>}
                      value={sharesText(fit.awardShares)}
                      sub={fit.awardValue != null ? `${money(fit.awardValue, 0)} today` : undefined}
                    />
                  </Grid>
                )}
                {fit.hasAwards && (
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat
                      label="Everything, with unvested awards"
                      value={money(fit.total, 0)}
                      sub="Including this buy"
                    />
                  </Grid>
                )}
              </Grid>

              <Grid container spacing={4}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Your biggest single bets, after this buy
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <Term k="concentration">Concentration</Term>: share of everything you own or are
                    due to get from stock awards.
                  </Typography>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Ticker</TableCell>
                        <TableCell align="right">Own</TableCell>
                        <TableCell align="right">Unvested</TableCell>
                        <TableCell align="right">Share</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {fit.exposures.map((e) => (
                        <TableRow
                          key={e.symbol}
                          selected={e.symbol === sym}
                          sx={{ "& td": { fontWeight: e.symbol === sym ? 700 : undefined } }}
                        >
                          <TableCell>
                            {e.symbol}
                            {e.symbol === sym ? " (this buy)" : ""}
                            {ETF_NAMES[e.symbol] ? " · fund" : ""}
                          </TableCell>
                          <TableCell align="right">{money(e.owned + e.buying, 0)}</TableCell>
                          <TableCell align="right">
                            {e.unvested ? money(e.unvested, 0) : "—"}
                          </TableCell>
                          <TableCell align="right">{pct(e.share, 0)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Does it move with what you have?
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <Term k="correlation">Correlation</Term> of daily moves over the past year.
                    Things that move together tend to fall together, so they spread your risk less.
                  </Typography>
                  {fit.related.length ? (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Ticker</TableCell>
                          <TableCell align="right">Correlation</TableCell>
                          <TableCell>In plain words</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {fit.related.map((r) => (
                          <TableRow key={r.symbol}>
                            <TableCell>
                              {r.symbol}
                              {r.why === "award" ? " (awards)" : ""}
                            </TableCell>
                            <TableCell align="right">{r.correlation.toFixed(2)}</TableCell>
                            <TableCell>{moveWords(r.correlation)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Nothing to compare yet: the lab needs a year of prices for the things you own.
                    </Typography>
                  )}
                </Grid>
              </Grid>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}

export default async function BuyCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string; amount?: string }>;
}) {
  const sp = await searchParams;
  const parsed = sp.symbol ? parseTickers(sp.symbol).symbols : [];
  const symbol = parsed.length === 1 ? parsed[0]! : null;
  const rawAmount = Number(sp.amount);
  const amount =
    Number.isFinite(rawAmount) && rawAmount > 0 ? Math.min(rawAmount, 1e9) : DEFAULT_AMOUNT;

  let view: BuyCheckView | null = null;
  let name: string | undefined;
  if (symbol) {
    view = await loadBuyCheck(symbol, amount);
    if (!view) return <LookUpView symbol={symbol} />;
    const db = getDb();
    const [stock, profile, info] = await Promise.all([
      getMyStock(db, symbol),
      getStockProfile(db, symbol),
      getSymbolInfo(db, symbol),
    ]);
    await refreshIfStale(symbol, view.check.situation.asOf, stock?.status === "ready");
    name =
      stock?.name ?? profile?.name ?? info?.name ?? sp500Member(symbol)?.name ?? ETF_NAMES[symbol];
  }

  return (
    <AppShell>
      <Stack spacing={3}>
        <div>
          <Typography variant="h1">Thinking of buying?</Typography>
          <Typography color="text.secondary">
            Check a stock against its own history and the S&amp;P 500 before you put money in.
          </Typography>
        </div>

        <PageExplainer>
          Type a ticker and how much you&apos;re thinking of putting in. The lab shows where
          today&apos;s price sits compared with its past, what happened after earlier days that
          looked like today, how a year of holding it compared with an S&amp;P 500 fund, and how
          much of your money would ride on it. It shows evidence from the past; it can&apos;t tell
          you what happens next, and it never says buy or don&apos;t.
        </PageExplainer>

        <Card>
          <CardContent>
            <BuyCheckForm
              key={`${symbol ?? ""}-${amount}`}
              initialSymbol={symbol ?? ""}
              initialAmount={amount}
              autoFocus={!symbol}
            />
          </CardContent>
        </Card>

        {view && <CheckResult v={view} name={name} />}

        {view && <AskAiCard symbol={view.check.symbol} />}

        {view && (
          <Alert severity="warning" variant="outlined">
            <Typography variant="subtitle2">Read this as evidence, not advice</Typography>
            <Typography variant="body2">
              Everything here looks backwards, using prices since {day(view.check.firstDate)}. Days
              that looked like today on a chart happened for different reasons, and there are only a
              few of them. Company news, earnings and the wider market decide what happens next, and
              none of that is in these numbers.
              {view.check.similar
                ? " A useful question: if this fell to the “lowest point within the year” above, would you be fine holding it?"
                : " A useful question: if this fell by half, would you be fine holding it?"}
            </Typography>
          </Alert>
        )}
      </Stack>
    </AppShell>
  );
}
