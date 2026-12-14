import Alert from "@mui/material/Alert";
import { phoneTableSx } from "@/components/phone-table";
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
import { getPot, jobsCollection } from "@strategy-lab/db";
import { AGGRESSIVE_EXAMPLES } from "@strategy-lab/engine";
import { glossaryEntry } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { TextLink, TickerLink } from "@/components/links";
import { PotChart } from "@/components/pots/PotChart";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, int, money, pct, signedPct } from "@/lib/format";
import { latestRunsByStrategy, recordLine } from "@/lib/records";
import { deletePotAction, stopPotAction } from "../actions";
import { PageHeader } from "@/components/PageHeader";
import { Stat } from "@/components/Stat";
import { MilestoneBadge, MilestoneGlow } from "@/components/brand/Milestone";
import { potMilestone, type Milestone } from "@/lib/delight";

export const dynamic = "force-dynamic";

function Tile({
  label,
  value,
  sub,
  change,
  milestone,
  celebrateId,
}: {
  label: React.ReactNode;
  value: string;
  sub?: string;
  change?: number;
  milestone?: Milestone | null;
  celebrateId?: string;
}) {
  return (
    <MilestoneGlow milestone={milestone ?? null} celebrateId={celebrateId} sx={{ flex: 1 }}>
      <Card sx={{ height: "100%" }}>
        <CardContent>
          <Stat
            label={
              milestone ? (
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <span>{label}</span>
                  <MilestoneBadge milestone={milestone} />
                </Stack>
              ) : (
                label
              )
            }
            value={value}
            change={change}
            {...(sub ? { sub } : {})}
          />
        </CardContent>
      </Card>
    </MilestoneGlow>
  );
}

export default async function PotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) notFound();
  const db = getDb();
  const pot = await getPot(db, id);
  if (!pot) notFound();
  const [busy, runs] = await Promise.all([
    jobsCollection(db).countDocuments({
      type: { $in: ["daily-update", "backtest"] },
      status: { $in: ["queued", "running"] },
    }),
    latestRunsByStrategy(pot.sleeves.filter((s) => !s.copy).map((s) => new ObjectId(s.strategyId))),
  ]);
  const s = pot.latest;
  const days = s?.curve.length ?? 0;
  const diff = s ? s.value - s.benchmarkValue : 0;
  const milestone = s
    ? potMilestone({ totalReturn: s.totalReturn, benchmarkReturn: s.benchmarkReturn, days })
    : null;
  const reasonTerm = (r: string) => glossaryEntry(r)?.term ?? r;

  return (
    <AppShell>
      <AutoRefresh active={busy > 0 || !s} ms={3000} />
      <Stack spacing={3}>
        <PageHeader
          eyebrow={<Term k="playMoneyPot">Play-money pot</Term>}
          title={pot.name}
          subtitle={
            <>
              {money(pot.amount, 0)} of pretend money, started with the {day(pot.startDate)} close.
              {s && ` Last updated with the ${day(s.asOf)} close.`}
            </>
          }
          meta={pot.status === "stopped" ? <Chip size="small" label="Stopped" /> : undefined}
          actions={
            <>
              {pot.status === "active" && (
                <ActionButton variant="outlined" action={stopPotAction.bind(null, id)}>
                  Stop updating
                </ActionButton>
              )}
              <ActionButton
                variant="outlined"
                color="error"
                action={deletePotAction.bind(null, id)}
              >
                Delete
              </ActionButton>
            </>
          }
        />

        <PageExplainer>
          the line that matters is your pot versus the same money left in SPY. Day-to-day wiggles
          mean little; check whether the pot stays ahead over months, and how deep its worst drop
          gets.
        </PageExplainer>

        {pot.error && <Alert severity="error">The last update failed: {pot.error}</Alert>}

        {!s ? (
          <EmptyState scene="brewing" title="Working out the first update">
            The lab is replaying the rules over the stored prices. This page refreshes by itself.
          </EmptyState>
        ) : (
          <>
            {days === 0 && (
              <Alert severity="info">
                Just started. The rules make their first decisions after the {day(pot.startDate)}{" "}
                close, and their first orders fill at the next market open. Check back tomorrow
                evening.
              </Alert>
            )}
            {days > 0 && days < 63 && (
              <Alert severity="info" variant="outlined">
                {days} trading day{days === 1 ? "" : "s"} so far. Over a few weeks the gap with SPY
                is mostly luck; give it about three months before reading much into it.
              </Alert>
            )}

            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
              <Tile
                label="Pot value"
                value={money(s.value, 0)}
                change={s.totalReturn}
                milestone={milestone}
                celebrateId={milestone ? `pot:${id}:${milestone.id}` : undefined}
                sub={`${signedPct(s.totalReturn)} since the start`}
              />
              <Tile
                label="Same money in SPY"
                value={money(s.benchmarkValue, 0)}
                sub={`${signedPct(s.benchmarkReturn)} · pot is ${diff >= 0 ? "ahead" : "behind"} by ${money(Math.abs(diff), 0)}`}
              />
              <Tile
                label={<Term k="maxDrawdown">Worst drop so far</Term>}
                value={pct(s.maxDrawdown)}
                sub={`SPY: ${pct(s.benchmarkMaxDrawdown)}`}
              />
              <Tile
                label="Trades finished"
                value={int(s.tradeCount)}
                sub={`Costs paid ${money(s.costsPaid, 0)} · cash ${money(s.cash, 0)}`}
              />
            </Stack>

            {s.curve.length > 1 && (
              <Card>
                <CardContent>
                  <Typography variant="h2" gutterBottom>
                    Day by day
                  </Typography>
                  <PotChart points={s.curve} amount={pot.amount} />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  Orders for the next open
                </Typography>
                {s.orders.length === 0 ? (
                  <Typography color="text.secondary">
                    None. The rules didn&apos;t ask for any trades after the {day(s.asOf)} close.
                  </Typography>
                ) : (
                  <Table size="small" sx={phoneTableSx}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Order</TableCell>
                        <TableCell>Ticker</TableCell>
                        <TableCell align="right">Shares</TableCell>
                        <TableCell>Strategy</TableCell>
                        <TableCell>Why</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {s.orders.map((o) => (
                        <TableRow key={`${o.sleeve}-${o.symbol}-${o.side}`}>
                          <TableCell>
                            <Chip
                              size="small"
                              label={o.side === "buy" ? "Buy" : "Sell"}
                              color={o.side === "buy" ? "success" : "error"}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>
                            <TickerLink symbol={o.symbol} />
                          </TableCell>
                          <TableCell align="right" data-label="Shares">
                            {int(o.shares)}
                          </TableCell>
                          <TableCell data-wide>{o.sleeve}</TableCell>
                          <TableCell data-wide>
                            <Typography variant="body2">{o.why}</Typography>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mt: 1 }}
                >
                  These fill automatically in the pot at the next open price plus slippage. Nothing
                  is sent to a broker.
                </Typography>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  Holdings now
                </Typography>
                {s.positions.length === 0 ? (
                  <Typography color="text.secondary">All cash right now.</Typography>
                ) : (
                  <Table size="small" sx={phoneTableSx}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Ticker</TableCell>
                        <TableCell>Strategy</TableCell>
                        <TableCell align="right">Shares</TableCell>
                        <TableCell>Bought</TableCell>
                        <TableCell align="right">Last close</TableCell>
                        <TableCell align="right">Value</TableCell>
                        <TableCell align="right">Gain</TableCell>
                        <TableCell align="right">
                          <Term k="stopLoss">Sells at</Term>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {s.positions.map((p) => (
                        <TableRow key={`${p.sleeve}-${p.symbol}`}>
                          <TableCell sx={{ fontWeight: 700 }}>
                            <TickerLink symbol={p.symbol} />
                          </TableCell>
                          <TableCell data-wide>{p.sleeve}</TableCell>
                          <TableCell align="right" data-label="Shares">
                            {int(p.shares)}
                          </TableCell>
                          <TableCell data-label="Bought">
                            {day(p.entryDate)} at {money(p.entryPrice)}
                          </TableCell>
                          <TableCell align="right" data-label="Last close">
                            {money(p.lastClose)}
                          </TableCell>
                          <TableCell align="right" data-label="Value">
                            {money(p.value, 0)}
                          </TableCell>
                          <TableCell
                            align="right"
                            data-label="Gain"
                            sx={{ color: p.pnl >= 0 ? "success.main" : "error.main" }}
                          >
                            {signedPct(p.pnlPct)}
                          </TableCell>
                          <TableCell align="right" data-label="Sells at">
                            {p.stopLevel !== undefined ? money(p.stopLevel) : "rule only"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Strategies in this pot
            </Typography>
            <Stack spacing={2}>
              {pot.sleeves.map((sl) => {
                if (sl.copy) {
                  const now = s?.sleeves.find((x) => x.name === sl.name);
                  return (
                    <Box key={`copy-${sl.name}`}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        {sl.name}{" "}
                        <Typography component="span" variant="body2" color="text.secondary">
                          {sl.weight}% of the pot
                          {now && ` · ${money(now.start, 0)} → ${money(now.value, 0)}`}
                        </Typography>
                      </Typography>
                      <Typography variant="body2">
                        Copies the stock purchases and sales that{" "}
                        {sl.copy.members.map((m, i) => (
                          <span key={m.memberKey}>
                            {i > 0 && ", "}
                            <TextLink href={`/politicians/${m.memberKey}`}>{m.memberName}</TextLink>
                          </span>
                        ))}{" "}
                        report, {money(sl.copy.perBuy, 0)} per purchase, bought at the next open
                        after the report is public (never on their own trade date).
                      </Typography>
                    </Box>
                  );
                }
                const ex = AGGRESSIVE_EXAMPLES.find((e) => e.id === sl.exampleId);
                const now = s?.sleeves.find((x) => x.name === sl.name);
                const run = runs.get(sl.strategyId);
                const rec = recordLine(run);
                return (
                  <Box key={sl.strategyVersionId}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      <TextLink href={`/strategies/${sl.strategyId}`}>{sl.name}</TextLink>{" "}
                      <Typography component="span" variant="body2" color="text.secondary">
                        version {sl.strategyVersion} · {sl.weight}% of the pot
                        {now && ` · ${money(now.start, 0)} → ${money(now.value, 0)}`}
                      </Typography>
                    </Typography>
                    {ex && (
                      <Typography variant="body2" color="text.secondary">
                        {ex.tagline}
                      </Typography>
                    )}
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {run ? (
                        <>
                          <b>Backtest:</b> {rec}.{" "}
                          <TextLink href={`/runs/${run._id.toHexString()}`}>Open it</TextLink>
                        </>
                      ) : (
                        <span>Backtest of its past still running or not run yet.</span>
                      )}
                    </Typography>
                    {ex && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        <b>Main risk:</b> {ex.risks[0]}
                      </Typography>
                    )}
                  </Box>
                );
              })}
            </Stack>
          </CardContent>
        </Card>

        {s && s.recentTrades.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Finished trades
              </Typography>
              <Table size="small" sx={phoneTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>Ticker</TableCell>
                    <TableCell>Strategy</TableCell>
                    <TableCell>Bought</TableCell>
                    <TableCell>Sold</TableCell>
                    <TableCell>Why sold</TableCell>
                    <TableCell align="right">Result</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {s.recentTrades.map((t) => (
                    <TableRow key={`${t.sleeve}-${t.symbol}-${t.entryDate}`}>
                      <TableCell sx={{ fontWeight: 700 }}>
                        <TickerLink symbol={t.symbol} />
                      </TableCell>
                      <TableCell data-wide>{t.sleeve}</TableCell>
                      <TableCell data-label="Bought">
                        {day(t.entryDate)} at {money(t.entryPrice)}
                      </TableCell>
                      <TableCell data-label="Sold">
                        {day(t.exitDate)} at {money(t.exitPrice)}
                      </TableCell>
                      <TableCell data-label="Why sold">
                        <Term k={t.reason}>{reasonTerm(t.reason)}</Term>
                      </TableCell>
                      <TableCell
                        align="right"
                        data-label="Result"
                        sx={{ color: t.pnl >= 0 ? "success.main" : "error.main" }}
                      >
                        {money(t.pnl, 0)} ({signedPct(t.pnlPct)})
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {s && s.notes.length > 0 && (
          <Alert severity="info" variant="outlined">
            <Typography variant="subtitle2">Notes</Typography>
            {s.notes.map((n) => (
              <Typography key={n} variant="body2">
                {n}
              </Typography>
            ))}
          </Alert>
        )}

        <Typography variant="body2" color="text.secondary">
          How it works: each evening, after new prices download, every strategy in the pot is
          replayed from the start date with its share of the money. Older prices only warm up the
          averages. Stored prices never change, so past days in the pot never change either.{" "}
          <Term k="shortTermTax">Taxes</Term> aren&apos;t included.
        </Typography>
      </Stack>
    </AppShell>
  );
}
