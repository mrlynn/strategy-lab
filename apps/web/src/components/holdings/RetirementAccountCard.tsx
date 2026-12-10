import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  RETIREMENT_ACCOUNT_TYPES,
  SEGMENT_TYPES,
  explainSegment,
  segmentScenarios,
  sharesText,
} from "@strategy-lab/shared";
import { Stat } from "@/components/Stat";
import { Term } from "@/components/Term";
import { day, money, pct, signedPct } from "@/lib/format";
import type { AccountView, SegmentView } from "@/lib/retirement";
import { SignedMoney } from "./PortfolioSummary";
import { AccountActions, DeleteStatementButton, RetirementHistoryChart } from "./RetirementBits";

const SEGMENT_TERM: Record<string, string> = {
  "step-up": "stepUp",
  "dual-direction": "dualDirection",
  "dual-step-up": "dualStepUp",
};

const ACCOUNT_TERM: Record<string, string> = {
  "traditional-ira": "traditionalIra",
  "rollover-ira": "traditionalIra",
  "sep-ira": "traditionalIra",
  "simple-ira": "traditionalIra",
  "roth-ira": "rothIra",
  "401k": "k401",
  "roth-401k": "k401",
  "403b": "k401",
  annuity: "annuity",
};

function timeLeft(days: number | null): string {
  if (days == null) return "";
  if (days <= 0) return "ends today";
  if (days < 60) return `${days} days left`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `about ${months} months left`;
  return `about ${(days / 365.25).toFixed(1).replace(/\.0$/, "")} years left`;
}

/** One annuity segment explained with its own numbers. */
export function SegmentCard({ view }: { view: SegmentView }) {
  const { segment: s, position: p, standIn } = view;
  const termKey = SEGMENT_TERM[s.type];
  const scenarios = segmentScenarios(s);
  const perYearCap =
    s.cap != null && s.years && s.years > 1 ? (1 + s.cap) ** (1 / s.years) - 1 : null;
  return (
    <Box
      sx={{
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        p: 2,
      }}
    >
      <Stack
        direction="row"
        sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {s.index}
            {s.years ? `, ${s.years} year${s.years === 1 ? "" : "s"}` : ""}
          </Typography>
          <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", mt: 0.5 }}>
            <Chip
              size="small"
              label={
                termKey ? (
                  <Term k={termKey}>{SEGMENT_TYPES[s.type].label}</Term>
                ) : (
                  SEGMENT_TYPES[s.type].label
                )
              }
            />
            {s.buffer != null && (
              <Chip size="small" label={<Term k="buffer">{`−${pct(s.buffer, 0)} buffer`}</Term>} />
            )}
            {s.cap != null && (
              <Chip
                size="small"
                label={
                  <Term k="capRate">{`${s.type === "step-up" || s.type === "dual-step-up" ? "pays" : "cap"} ${pct(s.cap, 1)}`}</Term>
                }
              />
            )}
            {s.maturity && (
              <Chip
                size="small"
                variant="outlined"
                label={`ends ${day(s.maturity)} · ${timeLeft(view.daysLeft)}`}
              />
            )}
          </Stack>
        </Box>
        <Box sx={{ textAlign: "right" }}>
          <Typography variant="body2" color="text.secondary">
            <Term k="interimValue">Worth on the statement</Term>
          </Typography>
          <Typography sx={{ fontWeight: 600, fontSize: "1.2rem" }}>{money(p.value, 0)}</Typography>
          {s.invested != null && (
            <Typography variant="caption" color="text.secondary">
              {money(s.invested, 0)} put in
            </Typography>
          )}
        </Box>
      </Stack>

      <Stack spacing={0.5} sx={{ mt: 1.5 }}>
        {explainSegment(s).map((line) => (
          <Typography key={line} variant="body2">
            {line}
          </Typography>
        ))}
        {perYearCap != null && (
          <Typography variant="body2" color="text.secondary">
            The cap is for all {s.years} years together: {pct(s.cap, 0)} over {s.years} years is at
            most about {pct(perYearCap, 1)} a year.
          </Typography>
        )}
      </Stack>

      {standIn && (
        <Alert severity="info" variant="outlined" sx={{ mt: 1.5 }}>
          <Typography variant="body2">
            <b>So far:</b> the {s.index} is{" "}
            <b>
              {standIn.move >= 0 ? "up" : "down"} about {pct(Math.abs(standIn.move), 1)}
            </b>{" "}
            since this started on {day(standIn.startDate)}, judging by{" "}
            <Term k="indexStandIn">{standIn.symbol}</Term> to {day(standIn.date)}.
            {standIn.ifEndedNow != null && (
              <>
                {" "}
                If it ended at that level you&apos;d be credited{" "}
                <b>{signedPct(standIn.ifEndedNow, 1)}</b>
                {s.invested != null
                  ? ` (about ${money(s.invested * (1 + standIn.ifEndedNow), 0)})`
                  : ""}
                . It doesn&apos;t end until {day(s.maturity)}, so this can still change either way.
              </>
            )}
          </Typography>
        </Alert>
      )}

      {s.type !== "other" &&
        (s.cap != null || s.type === "standard" || s.type === "dual-direction") && (
          <Box sx={{ mt: 1.5, overflowX: "auto" }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
              What you&apos;d get at the end, for different index moves:
            </Typography>
            <Table size="small" sx={{ "& td, & th": { px: 1, whiteSpace: "nowrap" } }}>
              <TableBody>
                <TableRow>
                  <TableCell component="th" sx={{ color: "text.secondary" }}>
                    If the {s.index} ends
                  </TableCell>
                  {scenarios.map((r) => (
                    <TableCell key={r.move} align="right">
                      {r.move === 0
                        ? "flat"
                        : `${r.move > 0 ? "up" : "down"} ${pct(Math.abs(r.move), 0)}`}
                    </TableCell>
                  ))}
                </TableRow>
                <TableRow>
                  <TableCell component="th" sx={{ color: "text.secondary" }}>
                    You get
                  </TableCell>
                  {scenarios.map((r) => (
                    <TableCell
                      key={r.move}
                      align="right"
                      sx={{
                        fontWeight: 600,
                        color:
                          r.rate == null
                            ? undefined
                            : r.rate > 0
                              ? "success.main"
                              : r.rate < 0
                                ? "error.main"
                                : undefined,
                      }}
                    >
                      {r.rate == null ? "—" : r.rate === 0 ? "0%" : signedPct(r.rate, 1)}
                      {r.dollars != null && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block" }}
                        >
                          {money(r.dollars, 0)}
                        </Typography>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </Box>
        )}
    </Box>
  );
}

/** One retirement account: value, growth, history, and what's inside. */
export function RetirementAccountCard({ view }: { view: AccountView }) {
  const { account: a, latest } = view;
  const type = RETIREMENT_ACCOUNT_TYPES[a.accountType];
  const typeTerm = ACCOUNT_TERM[a.accountType];
  const growth =
    latest?.contributionsTotal != null && view.valueNow != null
      ? view.valueNow - latest.contributionsTotal
      : null;
  const surrenderGap =
    latest?.cashValue != null && latest.value > 0 ? latest.value - latest.cashValue : null;
  const stale = view.age != null && view.age > 100;

  return (
    <Card id={`account-${a.id}`}>
      <CardContent>
        <Stack
          direction="row"
          sx={{
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Box>
            <Typography variant="h2">{a.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {typeTerm ? <Term k={typeTerm}>{type.label}</Term> : type.label}
              {a.provider ? ` at ${a.provider}` : ""}
              {a.product ? ` · ${a.product}` : ""}
              {a.numberMasked ? ` · ${a.numberMasked}` : ""}
              {a.isAnnuity && a.accountType !== "annuity" && (
                <>
                  {" · "}
                  <Term k="annuity">an annuity</Term>
                </>
              )}
            </Typography>
          </Box>
          <AccountActions id={a.id} name={a.name} />
        </Stack>

        {latest ? (
          <>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  label="Worth"
                  sub={
                    view.repriced
                      ? `Funds at the ${day(view.valueDate)} close`
                      : `On the ${day(latest.asOf)} statement`
                  }
                >
                  {money(view.valueNow, 0)}
                </Stat>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  label="You've put in"
                  sub={latest.contributionsTotal == null ? "Not on the statement" : "In total"}
                >
                  {latest.contributionsTotal != null ? money(latest.contributionsTotal, 0) : "—"}
                </Stat>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  label="Grown by"
                  sub={growth != null ? "Worth minus money put in" : undefined}
                >
                  <SignedMoney
                    value={growth}
                    pctValue={
                      growth != null && latest.contributionsTotal
                        ? growth / latest.contributionsTotal
                        : null
                    }
                  />
                </Stat>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  label={<Term k="cashValue">Cash value</Term>}
                  sub={
                    surrenderGap && surrenderGap > 0
                      ? `${money(surrenderGap, 0)} less if closed now (surrender charge)`
                      : latest.cashValue != null
                        ? "If closed on the statement date"
                        : "Not on the statement"
                  }
                >
                  {latest.cashValue != null ? money(latest.cashValue, 0) : "—"}
                </Stat>
              </Grid>
            </Grid>
            {stale && (
              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                The newest statement is from {day(latest.asOf)}, {Math.round(view.age! / 30.44)}{" "}
                months ago. Add the latest one to bring this up to date.
              </Alert>
            )}
            {a.accountType !== "roth-ira" && a.accountType !== "roth-401k" && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                Tax is due on money taken out of this account, so the amount you could spend is less
                than its value.
              </Typography>
            )}
          </>
        ) : (
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            No statements saved yet.
          </Typography>
        )}

        {view.statements.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <RetirementHistoryChart
              points={view.statements.map((s) => ({ date: s.asOf, values: { [a.id]: s.value } }))}
              series={[
                { id: a.id, label: "Value", contributions: latest?.contributionsTotal ?? null },
              ]}
              height={220}
            />
          </Box>
        )}

        {view.segments.length > 0 && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h3" gutterBottom>
              How this annuity&apos;s money is invested
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              It&apos;s split into <Term k="segment">segments</Term>. Each follows one stock market
              index for a set time. You don&apos;t own the stocks: at the end of each segment the
              insurance company looks at how far the index moved and credits you a result, with
              protection against the first part of a fall (the <Term k="buffer">buffer</Term>) and a
              limit on the gain (the <Term k="capRate">cap</Term>). Index moves leave out dividends.
            </Typography>
            <Stack spacing={2}>
              {view.segments.map((sv) => (
                <SegmentCard key={sv.position.name} view={sv} />
              ))}
            </Stack>
          </>
        )}

        {(view.funds.length > 0 || view.others.length > 0) && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h3" gutterBottom>
              What it holds
            </Typography>
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Fund or option</TableCell>
                    <TableCell align="right">Shares</TableCell>
                    <TableCell align="right">On the statement</TableCell>
                    <TableCell align="right">Now</TableCell>
                    <TableCell align="right">Share of account</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[
                    ...view.funds,
                    ...view.others.map((p) => ({
                      position: p,
                      valueNow: null,
                      price: null,
                      priceDate: null,
                    })),
                  ].map((f) => (
                    <TableRow key={f.position.name}>
                      <TableCell>
                        {f.position.symbol ? <b>{f.position.symbol} </b> : null}
                        {f.position.name}
                      </TableCell>
                      <TableCell align="right">
                        {f.position.shares != null ? sharesText(f.position.shares) : "—"}
                      </TableCell>
                      <TableCell align="right">{money(f.position.value, 0)}</TableCell>
                      <TableCell align="right">
                        {f.valueNow != null ? (
                          <>
                            {money(f.valueNow, 0)}
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {day(f.priceDate)} close
                            </Typography>
                          </>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {latest?.value ? pct(f.position.value / latest.value, 0) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            {view.funds.some((f) => f.position.symbol && f.valueNow == null) && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Funds with a ticker move to today&apos;s value once the lab has prices newer than
                the statement; they download in the background after you save.
              </Typography>
            )}
          </>
        )}

        <Divider sx={{ my: 2.5 }} />
        <Typography variant="subtitle2" gutterBottom>
          Saved statements
        </Typography>
        <Stack spacing={0.5}>
          {[...view.statements].reverse().map((s) => (
            <Stack key={s.id} direction="row" sx={{ alignItems: "center", gap: 1 }}>
              <Typography variant="body2" sx={{ minWidth: 120 }}>
                {day(s.asOf)}
              </Typography>
              <Typography variant="body2" sx={{ minWidth: 110, fontWeight: 600 }}>
                {money(s.value, 0)}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
                {s.source === "pdf" ? "from a PDF" : "typed in"}
              </Typography>
              <DeleteStatementButton id={s.id} date={day(s.asOf)} />
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
