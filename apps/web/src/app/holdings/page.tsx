import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { lastSettledDay, sharesText } from "@strategy-lab/shared";
import { EmptyState } from "@/components/EmptyState";
import { AppShell } from "@/components/AppShell";
import { AddHoldingForm, ForgetAllButton } from "@/components/holdings/HoldingForms";
import { LiveHoldings } from "@/components/holdings/LiveHoldings";
import { LinkButton } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { day, money } from "@/lib/format";
import { loadPortfolio } from "@/lib/holdings";
import { loadAwards } from "@/lib/rsu";
import { alpacaKeys } from "@/lib/live/alpaca";
import { finnhubKey } from "@/lib/live/finnhub";
import { loadRetirement } from "@/lib/retirement";
import { RETIREMENT_ACCOUNT_TYPES } from "@strategy-lab/shared";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function HoldingsPage() {
  const [pf, awards, rt] = await Promise.all([loadPortfolio(), loadAwards(), loadRetirement()]);
  const hasRetirement = rt.accounts.length > 0;
  const accounts = [...new Set(pf.rows.map((r) => r.holding.account))];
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

        <LiveHoldings
          holdings={pf.rows.map((r) => r.holding)}
          stored={pf.prices}
          accounts={pf.accounts}
          lastImport={pf.lastImport}
          live={Boolean(alpacaKeys() || finnhubKey())}
          settledDay={lastSettledDay(Date.now(), null)}
          retirementTotal={hasRetirement ? rt.total : null}
          unvestedValue={awards.totals.unvestedValue}
        >
          {empty && (
            <EmptyState
              title="Tell the lab what you own"
              action={
                <LinkButton variant="contained" href="/holdings/import">
                  Import from E*TRADE
                </LinkButton>
              }
            >
              Two ways. The quickest is to download your portfolio from E*TRADE as a file and import
              it: the lab walks you through it. Or type each holding in below.
            </EmptyState>
          )}
        </LiveHoldings>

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
