import Alert from "@mui/material/Alert";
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
import {
  describeAlert,
  jobsCollection,
  latestDailySignals,
  listPots,
  listStrategies,
  unseenTriggeredAlerts,
} from "@strategy-lab/db";
import { phoneTableSx } from "@/components/phone-table";
import { positionOf, sharesText, type SignalRow } from "@strategy-lab/shared";
import { EmptyState } from "@/components/EmptyState";
import { PortfolioSummary } from "@/components/holdings/PortfolioSummary";
import { loadPortfolio } from "@/lib/holdings";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { LinkButton, TextLink, TickerLink } from "@/components/links";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { FollowPicker } from "@/components/today/FollowPicker";
import { SignalChip, TRUST_LOOK } from "@/components/today/SignalChip";
import { BriefingCard } from "@/components/assistant/BriefingCard";
import { getDb } from "@/lib/db";
import { loadSettings } from "@/lib/settings";
import { day, money, pct, signedPct } from "@/lib/format";
import { unfollowRule, updateNow } from "./actions";
import { dismissAlerts } from "@/app/stocks/watch-actions";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

const ORDER = { sell: 0, buy: 1, hold: 2, wait: 3 } as const;

export default async function TodayPage() {
  const db = getDb();
  const [readings, strategies, pots, busy, fired, pf, settings] = await Promise.all([
    latestDailySignals(db),
    listStrategies(db),
    listPots(db),
    jobsCollection(db).countDocuments({
      type: "daily-update",
      status: { $in: ["queued", "running"] },
    }),
    unseenTriggeredAlerts(db),
    loadPortfolio(),
    loadSettings(),
  ]);
  const followedIds = new Set(readings.map((r) => r.follow.strategyId.toHexString()));
  const pickable = strategies
    .filter((s) => !followedIds.has(s._id.toHexString()))
    .map((s) => ({ id: s._id.toHexString(), name: s.name }));
  const asOf = readings
    .map((r) => r.latest?.asOf)
    .filter(Boolean)
    .sort()
    .at(-1);
  const activePots = pots.filter((p) => p.status === "active");

  // Signals that ask for action on things you don't hold long-term.
  const actionable: { name: string; row: SignalRow; isNew: boolean }[] = [];
  for (const r of readings) {
    const prev = new Map((r.previous?.rows ?? []).map((x) => [x.symbol, x.action]));
    for (const row of r.latest?.rows ?? [])
      if ((row.action === "buy" || row.action === "sell") && !row.longTerm)
        actionable.push({
          name: r.follow.name,
          row,
          isNew: r.previous != null && prev.get(row.symbol) !== row.action,
        });
  }

  return (
    <AppShell>
      <AutoRefresh active={busy > 0} />
      <Stack spacing={3}>
        <PageHeader
          title="Today"
          subtitle={
            <>
              What the rules you follow say after{" "}
              {asOf ? `the ${day(asOf)} close` : "the latest close"}. This updates by itself each
              evening once new prices are downloaded.
            </>
          }
          actions={
            <ActionButton
              variant="outlined"
              action={updateNow}
              pendingLabel="Queuing…"
              disabled={busy > 0}
            >
              {busy > 0 ? "Updating…" : "Update now"}
            </ActionButton>
          }
        />

        {fired.length > 0 && (
          <Alert
            severity="warning"
            action={
              <ActionButton color="inherit" size="small" action={dismissAlerts}>
                Got it
              </ActionButton>
            }
          >
            <b>Alerts that went off:</b>{" "}
            {fired.map((a, i) => (
              <span key={a._id.toHexString()}>
                {i > 0 && "; "}
                <TextLink href={`/stocks/${a.symbol}`}>{a.symbol}</TextLink>{" "}
                {a.triggeredAt
                  ? `${describeAlert(a).replace(/^\S+ /, "")}: went off at ${money(a.triggeredPrice)} on ${day(a.triggeredDate)}`
                  : `closed ${a.direction} ${money(a.price)} on ${day(a.triggeredDate)} (${money(a.triggeredClose)})`}
                {a.note ? ` — ${a.note}` : ""}
              </span>
            ))}{" "}
            · See all on the <TextLink href="/watchlist">Watchlist</TextLink>.
          </Alert>
        )}

        <PageExplainer>
          each evening the lab checks the rules you follow against the newest prices and writes down
          what each one would do tomorrow. Glance at it; you don&apos;t have to act on any of it.
        </PageExplainer>

        {settings.ai.briefing && <BriefingCard />}

        {pf.rows.length > 0 ? (
          <Card>
            <CardContent>
              <Stack direction="row" sx={{ alignItems: "center", mb: 2 }}>
                <Typography variant="h2" sx={{ flexGrow: 1 }}>
                  What you own{pf.asOf ? ` after the ${day(pf.asOf)} close` : ""}
                </Typography>
                <LinkButton size="small" href="/holdings">
                  Details
                </LinkButton>
              </Stack>
              <PortfolioSummary totals={pf.totals} asOf={pf.asOf} compact />
            </CardContent>
          </Card>
        ) : (
          <Alert
            severity="info"
            action={
              <LinkButton color="inherit" size="small" href="/holdings/import">
                Import from E*TRADE
              </LinkButton>
            }
          >
            Tell the lab what you own and this page will also show what your stocks are worth and
            how they moved today.
          </Alert>
        )}

        {readings.length === 0 ? (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Follow a rule to see its daily signal
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                Pick a strategy you&apos;ve backtested. Each evening the lab replays it over all the
                stored prices and tells you where it stands now: buy, sell, keep holding or stay
                out, with the reason in plain words. Rules whose test period held up deserve the
                most attention. You can also follow a rule from any backtest result page.
              </Typography>
              {pickable.length ? (
                <FollowPicker strategies={pickable} />
              ) : (
                <EmptyState compact title="No saved strategies yet">
                  Try one on <TextLink href="/stocks">My stocks</TextLink> or pick an example on{" "}
                  <TextLink href="/strategies">Strategies</TextLink>.
                </EmptyState>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  At a glance
                </Typography>
                {actionable.length === 0 ? (
                  <Typography color="text.secondary">
                    No buy or sell signals tonight. Everything is either <b>keep holding</b> or{" "}
                    <b>stay out</b>
                    {readings.some((r) =>
                      r.latest?.rows.some(
                        (x) => x.longTerm && (x.action === "sell" || x.action === "buy"),
                      ),
                    )
                      ? ", apart from signals on your long-term holdings (shown below for information)"
                      : ""}
                    .
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    {actionable.map(({ name, row, isNew }) => (
                      <Stack
                        key={`${name}-${row.symbol}`}
                        direction="row"
                        spacing={1.5}
                        sx={{ alignItems: "center" }}
                      >
                        <SignalChip action={row.action} />
                        <Typography sx={{ fontWeight: 700, minWidth: 56 }}>
                          <TickerLink symbol={row.symbol} />
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {name}
                        </Typography>
                        {isNew && <Chip size="small" color="warning" label="New tonight" />}
                      </Stack>
                    ))}
                  </Stack>
                )}
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  <b>Buy</b> and <b>Sell</b> mean the rule would trade at the next day&apos;s open.{" "}
                  <b>Keep holding</b> means the rule would own it right now. <b>Stay out</b> means
                  it wouldn&apos;t. Signals on stocks you marked as{" "}
                  <Term k="longTermHolding">long-term holdings</Term> are information only (change
                  that on <TextLink href="/stocks">My stocks</TextLink>).
                </Typography>
              </CardContent>
            </Card>

            {readings.map(({ follow, latest }) => {
              const trust = latest?.trust;
              const look = trust ? TRUST_LOOK[trust.level] : null;
              const rows = [...(latest?.rows ?? [])].sort(
                (a, b) => ORDER[a.action] - ORDER[b.action] || a.symbol.localeCompare(b.symbol),
              );
              return (
                <Card key={follow._id.toHexString()}>
                  <CardContent>
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      sx={{ alignItems: { sm: "center" }, mb: 1 }}
                    >
                      <Typography variant="h2" sx={{ flexGrow: 1 }}>
                        <TextLink
                          href={`/strategies/${follow.strategyId.toHexString()}`}
                          underline="hover"
                          color="inherit"
                        >
                          {follow.name}
                        </TextLink>{" "}
                        <Chip
                          size="small"
                          label={`version ${follow.strategyVersion}`}
                          sx={{ verticalAlign: "middle" }}
                        />
                      </Typography>
                      {look && <Chip label={look.label} color={look.color} />}
                    </Stack>
                    {!latest ? (
                      <Typography color="text.secondary">
                        Working it out… this takes a few seconds once the worker picks it up.
                      </Typography>
                    ) : (
                      <>
                        {trust && (
                          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            <Term k="outOfSample">Test period</Term> since {day(trust.testStart)}:{" "}
                            {pct(trust.testCagr)} a year vs {pct(trust.benchTestCagr)} just holding{" "}
                            {trust.benchmark}; worst drop {pct(trust.testMaxDrawdown)} vs{" "}
                            {pct(trust.benchTestMaxDrawdown)}. {trust.testTrades} trade
                            {trust.testTrades === 1 ? "" : "s"} in the test period. {trust.headline}
                          </Typography>
                        )}
                        {trust?.level === "warning" && (
                          <Alert severity="warning" sx={{ mb: 2 }}>
                            This rule fell apart on the data it wasn&apos;t tuned on. Its signals
                            are shown, but there&apos;s little reason to act on them.
                          </Alert>
                        )}
                        <Table size="small" sx={phoneTableSx}>
                          <TableHead>
                            <TableRow>
                              <TableCell>Ticker</TableCell>
                              <TableCell>The rule says</TableCell>
                              <TableCell>Why</TableCell>
                              <TableCell align="right">Last close</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {rows.map((row) => {
                              const pos = positionOf(pf, row.symbol);
                              return (
                                <TableRow key={row.symbol}>
                                  <TableCell>
                                    <Typography sx={{ fontWeight: 700 }}>
                                      <TickerLink symbol={row.symbol} />
                                    </Typography>
                                    {pos && (
                                      <Typography variant="caption" color="text.secondary">
                                        You own {sharesText(pos.shares)}
                                        {pos.value != null ? ` (${money(pos.value, 0)})` : ""}
                                      </Typography>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                                      <SignalChip action={row.action} muted={row.longTerm} />
                                      {row.longTerm && (
                                        <Typography variant="caption" color="text.secondary">
                                          Long-term: info only
                                        </Typography>
                                      )}
                                    </Stack>
                                  </TableCell>
                                  <TableCell data-wide>
                                    <Typography variant="body2">{row.why}</Typography>
                                  </TableCell>
                                  <TableCell align="right" data-label="Last close">
                                    {row.lastClose !== undefined ? money(row.lastClose) : "—"}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                        {latest.rows.some((r) => r.action === "hold") && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block", mt: 1 }}
                          >
                            Gains and losses are for the rule&apos;s own simulated trade since it
                            last bought, not your real position (that&apos;s on{" "}
                            <TextLink href="/holdings">What I own</TextLink>).
                          </Typography>
                        )}
                      </>
                    )}
                    <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                      <ActionButton
                        size="small"
                        color="error"
                        action={unfollowRule.bind(null, follow._id.toHexString())}
                      >
                        Stop following
                      </ActionButton>
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}

            {pickable.length > 0 && (
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                    Follow another rule
                  </Typography>
                  <FollowPicker strategies={pickable} />
                </CardContent>
              </Card>
            )}
          </>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              <Term k="playMoneyPot">Play-money pots</Term>
            </Typography>
            {activePots.length === 0 ? (
              <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
                <Typography color="text.secondary">
                  Curious about a more aggressive approach without risking real money? Set aside a
                  pretend amount, pick one or more strategies, and the lab trades it forward day by
                  day so you can compare it with simply holding SPY over the coming weeks.
                </Typography>
                <LinkButton variant="contained" href="/pots/new">
                  Start a play-money pot
                </LinkButton>
              </Stack>
            ) : (
              <Stack spacing={1.5}>
                {activePots.map((p) => (
                  <Stack
                    key={p._id.toHexString()}
                    direction={{ xs: "column", sm: "row" }}
                    spacing={2}
                  >
                    <TextLink
                      href={`/pots/${p._id.toHexString()}`}
                      sx={{ minWidth: 220, fontWeight: 600 }}
                    >
                      {p.name}
                    </TextLink>
                    <Typography variant="body2" color="text.secondary">
                      {p.latest
                        ? `${money(p.latest.value, 0)} (${signedPct(p.latest.totalReturn)}) vs ${money(p.latest.benchmarkValue, 0)} in SPY (${signedPct(p.latest.benchmarkReturn)}). ${p.latest.orders.length ? `${p.latest.orders.length} order${p.latest.orders.length > 1 ? "s" : ""} for the next open.` : "No orders for the next open."}`
                        : "Waiting for its first update."}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "75ch" }}>
          This page reports what <b>your chosen rules</b> say, nothing more. It isn&apos;t advice,
          it doesn&apos;t know your finances or taxes, and a rule that worked in the past can stop
          working. The lab never places real orders.
        </Typography>
      </Stack>
    </AppShell>
  );
}
