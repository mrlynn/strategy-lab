import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { listMyStocks } from "@strategy-lab/db";
import { positionOf, sharesText, type MyStockStatus } from "@strategy-lab/shared";
import { EmptyState } from "@/components/EmptyState";
import { SignedMoney } from "@/components/holdings/PortfolioSummary";
import { AppShell } from "@/components/AppShell";
import { LinkButton, TextLink } from "@/components/links";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { AddStocksForm } from "@/components/stocks/AddStocksForm";
import { LongTermSwitch } from "@/components/stocks/LongTermSwitch";
import { RemoveStockButton } from "@/components/stocks/RemoveStockButton";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, int, money, signedPct } from "@/lib/format";
import { loadPortfolio } from "@/lib/holdings";
import { loadAwards } from "@/lib/rsu";
import { PageHeader } from "@/components/PageHeader";
import { StockLogo } from "@/components/stocks/StockLogo";

export const dynamic = "force-dynamic";

const STATUS: Record<
  MyStockStatus,
  { label: string; color: "default" | "success" | "warning" | "error" | "info" }
> = {
  checking: { label: "Checking ticker", color: "info" },
  downloading: { label: "Downloading prices", color: "info" },
  ready: { label: "Ready", color: "success" },
  "not-found": { label: "Not found", color: "warning" },
  failed: { label: "Failed", color: "error" },
};

export default async function MyStocksPage() {
  const [stocks, pf, awards] = await Promise.all([
    listMyStocks(getDb()),
    loadPortfolio(),
    loadAwards(),
  ]);
  const unvestedBy = new Map<string, number>();
  for (const v of awards.grants)
    unvestedBy.set(v.grant.symbol, (unvestedBy.get(v.grant.symbol) ?? 0) + v.summary.unvested);
  const owns = pf.rows.length > 0;
  const showOwnColumn = owns || unvestedBy.size > 0;
  const busy = stocks.some((s) => s.status === "checking" || s.status === "downloading");

  return (
    <AppShell>
      <AutoRefresh active={busy} />
      <Stack spacing={3}>
        <PageHeader
          title="My stocks"
          subtitle={
            <>
              Add the stocks you own or are curious about. The lab checks each ticker, downloads its
              daily prices back to 2016, and keeps them up to date every evening. Then you can try a
              rule on any of them, such as “sell after a 15% drop”, and see how it would have done
              against simply holding. Looking for new ones?{" "}
              <TextLink href="/research">Research stocks and browse ideas</TextLink>.
            </>
          }
          actions={
            stocks.some((s) => s.status === "ready") ? (
              <LinkButton variant="outlined" href="/stocks/compare">
                Compare them with the market
              </LinkButton>
            ) : undefined
          }
        />

        {owns ? (
          <Alert
            severity="success"
            variant="outlined"
            action={
              <LinkButton color="inherit" size="small" href="/holdings">
                See details
              </LinkButton>
            }
          >
            <b>What you own:</b> {money(pf.totals.value, 0)}
            {pf.totals.gainPct != null && (
              <>
                , <SignedMoney value={pf.totals.gain} pctValue={pf.totals.gainPct} /> since you
                bought
              </>
            )}
            . The <b>You own</b> column below shows each stock.
          </Alert>
        ) : (
          <Alert
            severity="info"
            action={
              <LinkButton color="inherit" size="small" href="/holdings/import">
                Import from E*TRADE
              </LinkButton>
            }
          >
            Tell the lab how many shares you own and what you paid, and it will show what each stock
            is worth and how much it has gained.
          </Alert>
        )}

        <Card>
          <CardContent>
            <AddStocksForm />
          </CardContent>
        </Card>

        {stocks.length === 0 ? (
          <EmptyState title="No stocks on your list yet">
            Type a ticker above, for example AAPL for Apple, and the lab starts collecting its
            prices.
          </EmptyState>
        ) : (
          <Card>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Ticker</TableCell>
                  <TableCell>Name</TableCell>
                  {showOwnColumn && <TableCell align="right">You own</TableCell>}
                  <TableCell>Status</TableCell>
                  <TableCell>Prices stored</TableCell>
                  <TableCell>
                    <Term k="longTermHolding">Long-term holding?</Term>
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {stocks.map((s) => {
                  const st = STATUS[s.status];
                  const working = s.status === "checking" || s.status === "downloading";
                  const pos = positionOf(pf, s.symbol);
                  const unvested = unvestedBy.get(s.symbol) ?? 0;
                  return (
                    <TableRow key={s.symbol} hover>
                      <TableCell sx={{ fontWeight: 700 }}>
                        <Box
                          component="span"
                          sx={{ display: "inline-flex", alignItems: "center", gap: 1.25 }}
                        >
                          <StockLogo symbol={s.symbol} size={28} />
                          {s.status === "ready" ? (
                            <TextLink href={`/stocks/${encodeURIComponent(s.symbol)}`}>
                              {s.symbol}
                            </TextLink>
                          ) : (
                            s.symbol
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        {s.name ?? "—"}
                        {s.message && (
                          <Typography variant="body2" color="text.secondary">
                            {s.message}
                          </Typography>
                        )}
                      </TableCell>
                      {showOwnColumn && (
                        <TableCell align="right">
                          {pos ? (
                            <>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {money(pos.value, 0)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {sharesText(pos.shares)} sh
                                {pos.gainPct != null && (
                                  <>
                                    {" · "}
                                    <SignedMoney value={pos.gain} /> ({signedPct(pos.gainPct, 0)})
                                  </>
                                )}
                              </Typography>
                            </>
                          ) : !unvested ? (
                            <Typography variant="body2" color="text.secondary">
                              —
                            </Typography>
                          ) : null}
                          {unvested > 0 && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              <TextLink href="/holdings/awards">
                                + {sharesText(unvested)} unvested
                              </TextLink>
                            </Typography>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        <Chip
                          size="small"
                          label={st.label}
                          color={st.color}
                          icon={working ? <CircularProgress size={12} /> : undefined}
                        />
                      </TableCell>
                      <TableCell>
                        {s.firstDate
                          ? `${day(s.firstDate)} to ${day(s.lastDate)} (${int(s.bars)} days)`
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <LongTermSwitch symbol={s.symbol} value={s.longTerm === true} />
                      </TableCell>
                      <TableCell align="right">
                        <RemoveStockButton symbol={s.symbol} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}

        <Alert severity="warning" variant="outlined">
          <Typography variant="subtitle2">Two things to keep in mind</Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <b>One stock is noisy.</b> A single company&apos;s price can jump or fall on one piece
            of news, so a rule that looks great on one stock may have just been lucky with a few
            events. Trust a rule more when it helps on several of your stocks, and check the{" "}
            <Term k="outOfSample">test period</Term>, not just the whole run.
          </Typography>
          <Typography variant="body2">
            <b>The lab doesn&apos;t give advice.</b> It shows what a rule would have done with past
            prices. It never says what to buy or sell, and past results don&apos;t promise future
            ones.
          </Typography>
        </Alert>
        <Typography variant="body2" color="text.secondary">
          Removing a stock takes it off this list and out of the nightly refresh. Its stored prices
          stay, so past backtests can still be rerun.
        </Typography>
      </Stack>
    </AppShell>
  );
}
