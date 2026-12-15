import Download from "@mui/icons-material/FileDownloadOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { FILING_STATUS_LABELS, longTermFrom, sharesText } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { ChipLink, LinkButton, TextLink } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Stat } from "@/components/Stat";
import { SalesTable } from "@/components/taxes/SalesTable";
import { TaxProfileForm } from "@/components/taxes/TaxProfileForm";
import { Term } from "@/components/Term";
import { day, money, pct } from "@/lib/format";
import { NOT_ADVICE } from "@/lib/tax-export";
import { loadTaxes } from "@/lib/taxes";

export const dynamic = "force-dynamic";

export default async function TaxesPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const { year: y } = await searchParams;
  const thisYear = new Date().getUTCFullYear();
  const asked = Number(y);
  const year = Number.isInteger(asked) && asked >= 1990 && asked <= 2100 ? asked : thisYear;
  const v = await loadTaxes(year);
  const e = v.estimate;
  const n = e.netting;
  const netShortYear = n.shortGains - n.shortLosses;
  const netLongYear = n.longGains - n.longLosses;
  const missing = v.lots.filter((l) => l.basisFrom === "missing").length;
  const assumed = v.lots.filter((l) => l.termFrom === "assumed").length;
  const found = v.lots.filter((l) => l.washFound > 0);
  const yearIsOpen = year === Number(v.today.slice(0, 4));

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="My money"
          title="Taxes on what I own"
          subtitle="What selling shares and stock awards vesting add to your tax bill, in plain numbers, with warnings before you make a costly move."
          actions={
            <Stack direction="row" spacing={1}>
              <LinkButton variant="contained" href="/taxes/import">
                Import sales
              </LinkButton>
              <LinkButton variant="outlined" href="/holdings">
                What I own
              </LinkButton>
            </Stack>
          }
        />

        <PageExplainer>
          the tax side of your investments. You pay tax when you <b>sell</b> shares for more than
          you paid (a <Term k="realizedGain">realized gain</Term>), and when{" "}
          <Term k="vestIncome">stock awards vest</Term>. How long you held a stock matters:{" "}
          <Term k="shortTermGain">a year or less</Term> is taxed like pay,{" "}
          <Term k="longTermGain">more than a year</Term> at lower rates. Import your broker&apos;s
          gains and losses file, fill in the short &ldquo;About you&rdquo; box, and the lab adds it
          all up for the year.
        </PageExplainer>

        <Alert severity="warning" variant="outlined">
          {NOT_ADVICE}
        </Alert>

        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
          {v.years.map((yy) => (
            <ChipLink
              key={yy}
              href={`/taxes?year=${yy}`}
              label={yy === thisYear ? `${yy} (this year)` : String(yy)}
              color={yy === year ? "primary" : "default"}
              variant={yy === year ? "filled" : "outlined"}
            />
          ))}
        </Stack>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              {year} at a glance
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
                gap: 3,
                my: 2,
              }}
            >
              <Stat
                label={<Term k="shortTermGain">Short-term gains</Term>}
                value={money(netShortYear, 0)}
                change={netShortYear}
                sub={`${v.lots.filter((l) => l.term === "short").length} lot(s) sold`}
              />
              <Stat
                label={<Term k="longTermGain">Long-term gains</Term>}
                value={money(netLongYear, 0)}
                change={netLongYear}
                sub={`${v.lots.filter((l) => l.term === "long").length} lot(s) sold`}
              />
              <Stat
                label={<Term k="vestIncome">Stock award pay</Term>}
                value={money(v.vestIncome, 0)}
                sub={
                  v.vests.length
                    ? `${v.vests.length} vest(s)${v.vests.some((x) => x.status === "upcoming") ? ", some still to come" : ""}`
                    : "no vests this year"
                }
              />
              <Stat
                label="Extra tax from selling (estimate)"
                value={money(e.totalFromSales, 0)}
                size="large"
                sub="federal + 3.8% + state"
              />
            </Box>
            <Typography>
              {headline(
                v.lots.length,
                netShortYear,
                netLongYear,
                e.totalFromSales,
                n.lossDeduction,
                n.carryForward,
              )}
            </Typography>
            {e.needsWages && (
              <Alert severity="info" sx={{ mt: 2 }}>
                Add your yearly pay in <b>About you</b> below. Your tax rate depends on your total
                income, so without it the estimate assumes you earn nothing else and is too low.
              </Alert>
            )}
            {e.borrowedRules && (
              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                The IRS hasn&apos;t published {year}&apos;s tax brackets yet, so this uses{" "}
                {e.rulesYear}&apos;s.
              </Alert>
            )}
          </CardContent>
        </Card>

        {v.vests.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Stock awards vesting in {year}
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                Each vest counts as pay on the day: the shares times that day&apos;s price. That
                same price becomes the shares&apos; <Term k="costBasis">price paid</Term>, so you
                aren&apos;t taxed on it twice when you sell.
              </Typography>
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Stock</TableCell>
                      <TableCell align="right">Shares</TableCell>
                      <TableCell align="right">Price that day</TableCell>
                      <TableCell align="right">Counted as pay</TableCell>
                      <TableCell>Long term from</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {v.vests.map((r) => (
                      <TableRow key={`${r.grantId}-${r.date}`}>
                        <TableCell>
                          {day(r.date)}
                          {r.status === "upcoming" && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              still to come
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{r.symbol}</TableCell>
                        <TableCell align="right">{sharesText(r.shares)}</TableCell>
                        <TableCell align="right">
                          {money(r.price)}
                          {r.priceFrom && r.priceFrom !== "close" && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: "block" }}
                            >
                              {r.priceFrom === "today" ? "today's price" : "your typed price"}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">{money(r.income, 0)}</TableCell>
                        <TableCell>{day(longTermFrom(r.date))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
              {e.vestIncome > 0 && !e.needsWages && (
                <Alert severity={e.vestGap > 500 ? "warning" : "success"} sx={{ mt: 2 }}>
                  {e.vestGap > 500 ? (
                    <>
                      These vests add about <b>{money(e.fedFromVests, 0)}</b> of federal tax.
                      Employers usually <Term k="supplementalWithholding">hold back 22%</Term>,
                      about {money(e.withheldOnVests, 0)}, so you may owe roughly{" "}
                      <b>{money(e.vestGap, 0)}</b> more when you file. An estimated tax payment or
                      extra withholding avoids a surprise (and a penalty).
                    </>
                  ) : (
                    <>
                      These vests add about {money(e.fedFromVests, 0)} of federal tax, and the usual
                      22% held back (about {money(e.withheldOnVests, 0)}) should roughly cover it.
                    </>
                  )}
                </Alert>
              )}
              {v.unpricedVests > 0 && (
                <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                  The lab has no price for {v.unpricedVests} vest(s), so they count as $0. Prices
                  download automatically once the stock trades; or type one on the{" "}
                  <TextLink href="/holdings/awards">Stock awards</TextLink> page.
                </Alert>
              )}
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Selling vested shares soon after they vest usually means a small gain or loss, taxed
                short term. Your stock plan&apos;s 1099-B often shows the price paid for RSUs as $0
                or leaves it blank: use the vest-day value above instead, or you&apos;d pay tax on
                that pay twice.
              </Typography>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Shares sold in {year}
            </Typography>
            {!v.lots.length && (
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                No sales for {year} yet.{" "}
                <TextLink href="/taxes/import">
                  Import your broker&apos;s gains and losses file
                </TextLink>{" "}
                or add a sale by hand.
              </Typography>
            )}
            <SalesTable lots={v.lots} sales={v.sales} />
            {(missing > 0 || assumed > 0) && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                {missing > 0 && (
                  <>{missing} sale(s) have no price paid, so they count as all gain. </>
                )}
                {assumed > 0 && <>{assumed} have no date bought, so they count as short term. </>}
                Press the pencil on a row to fill them in from your broker&apos;s records.
              </Alert>
            )}
            {found.length > 0 && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                The lab found {found.length} possible <Term k="washSale">wash sale(s)</Term> your
                broker didn&apos;t report:{" "}
                {money(
                  found.reduce((s, l) => s + l.washFound, 0),
                  0,
                )}{" "}
                of loss that doesn&apos;t count yet, because you bought the same stock (or an award
                of it vested) within 30 days.{" "}
                {v.profile.countFoundWashSales
                  ? "The estimate leaves those losses out."
                  : "The estimate still counts them (you turned that off below)."}{" "}
                Mention them to whoever does your taxes.
              </Alert>
            )}
            {v.shelteredLots.length > 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                {v.shelteredLots.length} sale(s) in retirement accounts (
                {[...new Set(v.shelteredLots.map((l) => l.account))].join(", ")}) are left out:
                selling inside an IRA or 401(k) isn&apos;t taxed.
              </Typography>
            )}
          </CardContent>
        </Card>

        {yearIsOpen && (v.harvest.length > 0 || v.watch.length > 0) && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Before you sell
              </Typography>
              {v.harvest.length > 0 && (
                <>
                  <Typography sx={{ mb: 1 }}>
                    These are worth less than you paid. Selling one would create a loss that cancels
                    the same amount of gains this year (
                    <Term k="taxLossHarvesting">tax-loss harvesting</Term>), as long as you
                    don&apos;t buy it back within 30 days.
                  </Typography>
                  <Stack component="ul" spacing={0.5} sx={{ pl: 2.5, my: 0 }}>
                    {v.harvest.slice(0, 8).map((h) => (
                      <Typography component="li" key={`${h.account}-${h.symbol}`}>
                        <b>{h.symbol}</b> ({sharesText(h.shares)} shares, {h.account}):{" "}
                        {money(h.loss, 0)} below what you paid
                      </Typography>
                    ))}
                  </Stack>
                </>
              )}
              {v.watch.length > 0 && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  <Typography variant="subtitle2">Wash-sale windows</Typography>
                  {v.watch.map((w) => (
                    <Typography variant="body2" key={`${w.symbol}-${w.reason}-${w.date}`}>
                      <b>{w.symbol}</b>:{" "}
                      {w.reason === "upcoming-vest"
                        ? `${sharesText(w.shares)} award shares vest on ${day(w.date)}. Selling ${w.symbol} at a loss between ${day(w.from)} and ${day(w.until)} would be a wash sale.`
                        : `you bought ${sharesText(w.shares)} on ${day(w.date)}. Selling at a loss before ${day(w.until)} would be a wash sale.`}
                    </Typography>
                  ))}
                </Alert>
              )}
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                The lab doesn&apos;t say whether to sell: that depends on what you think of the
                stock, not just taxes.
              </Typography>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              How the estimate adds up
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              The lab works out your federal tax with and without your investments and shows the
              difference, using {FILING_STATUS_LABELS[v.profile.filingStatus].toLowerCase()} and the
              standard deduction.
            </Typography>
            <Table size="small" sx={{ maxWidth: 720 }}>
              <TableBody>
                <Row label="Net short-term (after losses carried in)" value={n.netShort} />
                <Row label="Net long-term (after losses carried in)" value={n.netLong} />
                {n.lossDeduction > 0 && (
                  <Row
                    label={<>Net loss taken off your other income (up to $3,000)</>}
                    value={-n.lossDeduction}
                  />
                )}
                {(n.carryForward.short > 0 || n.carryForward.long > 0) && (
                  <Row
                    label={<Term k="lossCarryover">Loss to carry into next year</Term>}
                    value={n.carryForward.short + n.carryForward.long}
                  />
                )}
                <Row label="Extra federal income tax from vests" value={e.fedFromVests} />
                <Row label="Extra federal income tax from sales" value={e.fedFromSales} />
                <Row
                  label={<Term k="niit">Net investment income tax (3.8%)</Term>}
                  value={e.niit}
                />
                <Row
                  label={`${v.profile.stateName} tax on sales (${pct(v.profile.stateRate, 2)})`}
                  value={e.stateFromSales}
                />
                <Row
                  label={`${v.profile.stateName} tax on vests (usually withheld by your employer)`}
                  value={e.stateFromVests}
                />
              </TableBody>
            </Table>
            {!e.needsWages && (
              <Typography sx={{ mt: 2 }}>
                Your next dollar of short-term gain is taxed at about{" "}
                <b>{pct(e.marginal.ordinary, 0)}</b> federal; your next dollar of long-term gain at{" "}
                <b>{pct(e.marginal.longTerm, 0)}</b>.
              </Typography>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Not included: dividends and interest, itemized deductions, credits, the alternative
              minimum tax, local earned-income tax, and Social Security and Medicare on vests (those
              are taken from the shares when they vest).
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              About you
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              Just enough for the estimate. Saved only in your own database.
            </Typography>
            <TaxProfileForm profile={v.profile} />
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Take it to your tax software or preparer
            </Typography>
            <Typography sx={{ mb: 2 }}>
              The spreadsheet lists every sale for {year} the way IRS Form 8949 does (short term
              first, wash-sale adjustments marked &ldquo;W&rdquo;), ready to compare with your
              1099-B or hand to a preparer. The summary is a one-page note in plain text with the
              totals, your vests and anything worth double-checking.
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <Button
                variant="contained"
                startIcon={<Download />}
                href={`/api/taxes/export?year=${year}&format=csv`}
              >
                Sales spreadsheet (CSV)
              </Button>
              <Button
                variant="outlined"
                startIcon={<Download />}
                href={`/api/taxes/export?year=${year}&format=md`}
              >
                Summary for a preparer (Markdown)
              </Button>
              <Button
                variant="text"
                startIcon={<Download />}
                href={`/api/taxes/export?year=${year}&format=json`}
              >
                Data file (JSON)
              </Button>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Most tax programs import sales straight from your broker, which is the official
              record. Use this file to check those numbers, fix RSU prices paid, and catch wash
              sales across accounts.
            </Typography>
          </CardContent>
        </Card>

        <Typography variant="caption" color="text.secondary" component="div">
          Where the figures come from:
          {v.sources.map((s) => (
            <Box component="div" key={s}>
              {s}
            </Box>
          ))}
        </Typography>
      </Stack>
    </AppShell>
  );
}

function Row({ label, value }: { label: React.ReactNode; value: number }) {
  return (
    <TableRow>
      <TableCell>{label}</TableCell>
      <TableCell align="right" sx={{ fontWeight: 600 }}>
        {money(value, 0)}
      </TableCell>
    </TableRow>
  );
}

function headline(
  count: number,
  st: number,
  lt: number,
  extra: number,
  lossDeduction: number,
  carry: { short: number; long: number },
): string {
  if (!count)
    return "No sales yet this year, so nothing extra from selling. Stock award vests, if any, are below.";
  const net = st + lt;
  if (net >= 0)
    return `You sold at a net gain of ${money(net, 0)}${lt > 0 && st > 0 ? `, ${money(lt, 0)} of it long term (the cheaper kind)` : ""}. That adds roughly ${money(extra, 0)} to your taxes.`;
  return `You sold at a net loss of ${money(-net, 0)}. ${money(lossDeduction, 0)} of it lowers this year's taxable income${carry.short + carry.long > 0 ? ` and ${money(carry.short + carry.long, 0)} carries into next year` : ""}.`;
}
