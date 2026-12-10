import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { sharesText } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import {
  AddHoldingForm,
  ForgetAllButton,
  HoldingRowActions,
} from "@/components/holdings/HoldingForms";
import { PortfolioSummary, SignedMoney } from "@/components/holdings/PortfolioSummary";
import { LinkButton, TextLink } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { day, money, pct, signedPct } from "@/lib/format";
import { loadPortfolio } from "@/lib/holdings";
import { loadAwards } from "@/lib/rsu";
import { loadRetirement } from "@/lib/retirement";
import { Stat } from "@/components/Stat";
import Grid from "@mui/material/Grid";
import { RETIREMENT_ACCOUNT_TYPES } from "@strategy-lab/shared";
import { PageHeader } from "@/components/PageHeader";
import { StockLogo } from "@/components/stocks/StockLogo";

export const dynamic = "force-dynamic";

export default async function HoldingsPage() {
  const [pf, awards, rt] = await Promise.all([loadPortfolio(), loadAwards(), loadRetirement()]);
  const stocksTotal = pf.totals.value + (pf.totals.cash ?? 0);
  const hasRetirement = rt.accounts.length > 0;
  const accounts = [...new Set(pf.rows.map((r) => r.holding.account))];
  const multi = accounts.length > 1;
  const empty = pf.rows.length === 0;

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="What I own"
          subtitle="Your real stocks and funds, what they're worth now and how much they've gained."
          actions={
            <LinkButton variant={empty ? "contained" : "outlined"} href="/holdings/import">
              Import from E*TRADE
            </LinkButton>
          }
        />

        <PageExplainer>
          the stocks and funds you really own, how many shares, and what you paid. The lab uses this
          to show what each one is worth and how much it has gained, and to make the what-ifs and
          Ask AI answers about your actual money. It only reads; it can never trade.
        </PageExplainer>

        {hasRetirement && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Everything together
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 3 }}>
                  <Stat label="Total" size="large" sub="Stocks, funds, cash and retirement">
                    {money(stocksTotal + rt.total, 0)}
                  </Stat>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label="Stocks, funds and cash"
                    sub={pf.asOf ? `At the ${day(pf.asOf)} close` : undefined}
                  >
                    {money(stocksTotal, 0)}
                  </Stat>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={<Term k="retirementAccount">Retirement accounts</Term>}
                    sub="Latest statements"
                  >
                    {money(rt.total, 0)}
                  </Stat>
                </Grid>
                {awards.totals.unvestedValue != null && awards.totals.unvestedValue > 0 && (
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat
                      label={<Term k="unvested">Awards still to vest</Term>}
                      sub="Not counted in the total: not yours yet"
                    >
                      {money(awards.totals.unvestedValue, 0)}
                    </Stat>
                  </Grid>
                )}
              </Grid>
            </CardContent>
          </Card>
        )}

        {empty ? (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Tell the lab what you own
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                Two ways. The quickest is to download your portfolio from E*TRADE as a file and
                import it: the lab walks you through it. Or type each holding in below.
              </Typography>
              <LinkButton variant="contained" href="/holdings/import">
                Import from E*TRADE
              </LinkButton>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  All together{pf.asOf ? `, at the ${day(pf.asOf)} close` : ""}
                </Typography>
                <PortfolioSummary totals={pf.totals} asOf={pf.asOf} />
              </CardContent>
            </Card>

            <Card>
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Ticker</TableCell>
                      {multi && <TableCell>Account</TableCell>}
                      <TableCell align="right">Shares</TableCell>
                      <TableCell align="right">
                        <Term k="costBasis">Paid (each)</Term>
                      </TableCell>
                      <TableCell align="right">Latest price</TableCell>
                      <TableCell align="right">
                        <Term k="marketValue">Worth now</Term>
                      </TableCell>
                      <TableCell align="right">
                        <Term k="unrealizedGain">Gain since bought</Term>
                      </TableCell>
                      <TableCell align="right">
                        <Term k="daysGain">Today</Term>
                      </TableCell>
                      <TableCell align="right">
                        <Term k="portfolioWeight">Share</Term>
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pf.rows.map((r) => {
                      const h = r.holding;
                      return (
                        <TableRow key={h.id} hover>
                          <TableCell sx={{ fontWeight: 700 }}>
                            <Box
                              component="span"
                              sx={{ display: "inline-flex", alignItems: "center", gap: 1.25 }}
                            >
                              <StockLogo symbol={h.symbol} size={28} />
                              <TextLink href={`/stocks/${encodeURIComponent(h.symbol)}`}>
                                {h.symbol}
                              </TextLink>
                            </Box>
                          </TableCell>
                          {multi && <TableCell>{h.account}</TableCell>}
                          <TableCell align="right">{sharesText(h.shares)}</TableCell>
                          <TableCell align="right">
                            {h.costPerShare != null ? money(h.costPerShare) : "—"}
                          </TableCell>
                          <TableCell align="right">
                            {money(r.price)}
                            {r.priceFrom === "file" && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block" }}
                              >
                                from E*TRADE{r.priceDate ? `, ${day(r.priceDate)}` : ""}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600 }}>
                            {money(r.value, 0)}
                          </TableCell>
                          <TableCell align="right">
                            <SignedMoney value={r.gain} />
                            {r.gainPct != null && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block" }}
                              >
                                {signedPct(r.gainPct)}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">
                            <SignedMoney value={r.dayGain} />
                          </TableCell>
                          <TableCell align="right">{pct(r.weight, 0)}</TableCell>
                          <TableCell align="right">
                            <HoldingRowActions
                              id={h.id}
                              symbol={h.symbol}
                              account={h.account}
                              shares={h.shares}
                              costPerShare={h.costPerShare}
                              imported={h.source === "import"}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {pf.accounts
                      .filter((a) => a.cash != null)
                      .map((a) => (
                        <TableRow key={`cash-${a.name}`}>
                          <TableCell sx={{ color: "text.secondary" }}>Cash</TableCell>
                          {multi && <TableCell>{a.name}</TableCell>}
                          <TableCell colSpan={4} />
                          <TableCell align="right" sx={{ color: "text.secondary" }}>
                            {money(a.cash, 0)}
                          </TableCell>
                          <TableCell colSpan={4} />
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </Box>
            </Card>
            <Typography variant="body2" color="text.secondary">
              Prices are the lab&apos;s latest stored closes, refreshed each evening. A holding the
              lab has no prices for yet (it starts downloading them as soon as you add one) uses the
              price in your E*TRADE file. Gains don&apos;t count dividends paid out as cash.
              {!multi && accounts[0] ? ` Account: ${accounts[0]}.` : ""}
              {pf.lastImport
                ? ` Last import: ${pf.lastImport.fileName}${pf.lastImport.fileAsOf ? ` (made ${day(pf.lastImport.fileAsOf)})` : ""}, saved ${day(pf.lastImport.at)}.`
                : ""}
            </Typography>
          </>
        )}

        <Card>
          <CardContent>
            <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
              <Box sx={{ flexGrow: 1, minWidth: 260 }}>
                <Typography variant="h2" gutterBottom>
                  <Term k="retirementAccount">Retirement accounts</Term>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {hasRetirement
                    ? rt.accounts
                        .map(
                          (v) =>
                            `${v.account.name}${v.account.name.includes(RETIREMENT_ACCOUNT_TYPES[v.account.accountType].label) ? "" : ` (${RETIREMENT_ACCOUNT_TYPES[v.account.accountType].label})`}: ${money(v.valueNow, 0)}${v.latest ? ` on ${day(v.valueDate ?? v.latest.asOf)}` : ""}`,
                        )
                        .join(". ") + "."
                    : "IRAs, 401(k)s and annuities. Drop in a statement PDF and the lab reads it, keeps a history of its value, and explains how it's invested."}
                </Typography>
              </Box>
              <LinkButton variant="outlined" href="/holdings/retirement">
                {hasRetirement ? "See retirement accounts" : "Add a retirement account"}
              </LinkButton>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
              <Box sx={{ flexGrow: 1, minWidth: 260 }}>
                <Typography variant="h2" gutterBottom>
                  Stock awards from work (<Term k="rsu">RSUs</Term>)
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {awards.grants.length ? (
                    <>
                      {awards.grants
                        .map(
                          (v) =>
                            `${v.grant.symbol}: ${sharesText(v.summary.unvested)} shares still to vest${v.summary.next ? `, next ${sharesText(v.summary.next.shares)} on ${day(v.summary.next.date)}` : ""}`,
                        )
                        .join(". ")}
                      .
                      {awards.totals.unvestedValue != null &&
                        ` About ${money(awards.totals.unvestedValue, 0)} at today's price, before tax.`}{" "}
                      Not counted above, because unvested shares aren&apos;t yours yet.
                    </>
                  ) : (
                    "Shares your employer has promised you on a vesting schedule. Add them to see what's vested, what's coming and when, kept apart from what you own."
                  )}
                </Typography>
              </Box>
              <LinkButton variant="outlined" href="/holdings/awards">
                {awards.grants.length ? "See vesting schedule" : "Add a stock award"}
              </LinkButton>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Add a holding by hand
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              For anything not in a file, or if you&apos;d rather type it. Adding a ticker
              that&apos;s already in the same account adds the shares and averages the price paid.
              The lab also puts it on My stocks so its prices download.
            </Typography>
            <AddHoldingForm accounts={accounts} />
          </CardContent>
        </Card>

        <Alert severity="info" variant="outlined">
          <Typography variant="body2">
            <b>Coming later:</b> importing your trade history (every buy and sell) from E*TRADE, so
            the lab can compare what you actually did with what a rule said to do. Today it knows
            what you own now, not how you got there.
          </Typography>
        </Alert>

        {!empty && (
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
            <Typography variant="body2" color="text.secondary">
              Everything on this page is kept only in your local database.
            </Typography>
            <ForgetAllButton />
          </Stack>
        )}
      </Stack>
    </AppShell>
  );
}
