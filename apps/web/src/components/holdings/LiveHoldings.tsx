"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  sharesText,
  valuePortfolio,
  withLivePrices,
  type BrokerAccount,
  type Holding,
  type HoldingValue,
  type PriceNow,
} from "@strategy-lab/shared";
import { useMemo, type ReactNode } from "react";
import { TextLink } from "@/components/links";
import { useLiveQuotes } from "@/components/live/liveBus";
import { Stat } from "@/components/Stat";
import { StockLogo } from "@/components/stocks/StockLogo";
import { Term } from "@/components/Term";
import { day, money, pct, signedPct } from "@/lib/format";
import { HoldingRowActions } from "./HoldingForms";
import { PortfolioSummary, SignedMoney } from "./PortfolioSummary";

const NONE: string[] = [];

/**
 * What you own and what it's worth: the stored closes first, then the same live
 * prices the ticker shows laid over them, so the two never disagree.
 */
export function LiveHoldings({
  holdings,
  stored,
  accounts,
  lastImport,
  live,
  settledDay,
  retirementTotal,
  unvestedValue,
  children,
}: {
  holdings: Holding[];
  stored: [string, PriceNow][];
  accounts: BrokerAccount[];
  lastImport: { at: string; fileName: string; fileAsOf: string | null } | null;
  /** There's a key to get live prices with. */
  live: boolean;
  /** The newest trading day whose close should be stored by now. */
  settledDay: string;
  /** Null when there are no retirement accounts. */
  retirementTotal: number | null;
  unvestedValue: number | null;
  /** Shown instead of the table when nothing is owned yet. */
  children?: ReactNode;
}) {
  const symbols = useMemo(() => [...new Set(holdings.map((h) => h.symbol))], [holdings]);
  const { quotes, status } = useLiveQuotes(live ? symbols : NONE);
  const { rows, totals } = useMemo(
    () =>
      valuePortfolio(
        holdings,
        withLivePrices(new Map(stored), Object.values(quotes)),
        accounts.reduce((s, a) => s + (a.cash ?? 0), 0),
      ),
    [holdings, stored, quotes, accounts],
  );

  const stocksTotal = totals.value + totals.cash;
  const names = [...new Set(holdings.map((h) => h.account))];
  const multi = names.length > 1;
  const asOf =
    rows
      .flatMap((r) => (r.priceFrom === "lab" && r.priceDate ? [r.priceDate] : []))
      .sort()
      .at(-1) ?? null;
  const moving = status?.phase === "open" && asOf === status.sessionDay;
  const when = moving ? "at live prices" : asOf ? `at the ${day(asOf)} close` : null;
  const isOld = (r: HoldingValue) =>
    r.priceFrom === "lab" && r.priceDate != null && r.priceDate < settledDay;
  const old = [...new Set(rows.filter(isOld).map((r) => r.holding.symbol))];
  // Give live prices a moment to arrive before saying anything is out of date.
  const behind =
    old.length > 0 &&
    (!live || (status != null && (status.problem != null || old.every((s) => quotes[s]))));

  return (
    <>
      {retirementTotal != null && (
        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Everything together
            </Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 3 }}>
                <Stat
                  roll={!moving}
                  label="Total"
                  size="large"
                  sub="Stocks, funds, cash and retirement"
                >
                  {money(stocksTotal + retirementTotal, 0)}
                </Stat>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  roll={!moving}
                  label="Stocks, funds and cash"
                  sub={when ? `${when[0]!.toUpperCase()}${when.slice(1)}` : undefined}
                >
                  {money(stocksTotal, 0)}
                </Stat>
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  label={<Term k="retirementAccount">Retirement accounts</Term>}
                  sub="Latest statements"
                >
                  {money(retirementTotal, 0)}
                </Stat>
              </Grid>
              {unvestedValue != null && unvestedValue > 0 && (
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={<Term k="unvested">Awards still to vest</Term>}
                    sub="Not counted in the total: not yours yet"
                  >
                    {money(unvestedValue, 0)}
                  </Stat>
                </Grid>
              )}
            </Grid>
          </CardContent>
        </Card>
      )}
      {children || (
        <>
          {behind && (
            <Alert severity="warning">
              <Typography variant="body2">
                Some prices below are out of date: the newest close the lab has for {old.join(", ")}{" "}
                is older than {day(settledDay)}. The lab catches up by itself while it&apos;s
                running and online. If this stays, the{" "}
                <TextLink href="/system">System page</TextLink> shows what went wrong with the last
                download.
              </Typography>
            </Alert>
          )}
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                All together{when ? `, ${when}` : ""}
              </Typography>
              <PortfolioSummary totals={totals} asOf={asOf} live={moving} />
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
                  {rows.map((r) => {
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
                          {(r.priceFrom === "file" || isOld(r)) && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {r.priceFrom === "file"
                                ? `from E*TRADE${r.priceDate ? `, ${day(r.priceDate)}` : ""}`
                                : `${day(r.priceDate)} close`}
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
                  {accounts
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
            {live
              ? "Prices are live while the market is open, and the last close the rest of the time."
              : "Prices are the lab's latest stored closes, refreshed after each trading day."}{" "}
            A holding the lab has no prices for yet (it starts downloading them as soon as you add
            one) uses the price in your E*TRADE file. Gains don&apos;t count dividends paid out as
            cash.
            {!multi && names[0] ? ` Account: ${names[0]}.` : ""}
            {lastImport
              ? ` Last import: ${lastImport.fileName}${lastImport.fileAsOf ? ` (made ${day(lastImport.fileAsOf)})` : ""}, saved ${day(lastImport.at)}.`
              : ""}
          </Typography>
        </>
      )}
    </>
  );
}
