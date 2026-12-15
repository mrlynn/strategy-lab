import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { AppShell } from "@/components/AppShell";
import { LinkButton } from "@/components/links";
import { PageHeader } from "@/components/PageHeader";
import { TaxImport } from "@/components/taxes/TaxImport";
import { Term } from "@/components/Term";

export const dynamic = "force-dynamic";

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <Stack component="ol" spacing={1} sx={{ pl: 2.5, my: 0 }}>
      {items.map((s, i) => (
        <Typography key={i} component="li">
          {s}
        </Typography>
      ))}
    </Stack>
  );
}

export default function ImportTaxesPage() {
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Taxes on what I own"
          title="Import sales from E*TRADE"
          subtitle="Your broker keeps a list of every share you've sold, with what you paid and what you got. Give that list to the lab and it works out your taxes from it."
          actions={
            <LinkButton variant="outlined" href="/taxes">
              Back to Taxes
            </LinkButton>
          }
        />

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Best: the Gains &amp; Losses download
            </Typography>
            <Typography sx={{ mb: 1 }}>
              It lists each batch of shares you sold with the date you bought it, so the lab can
              tell <Term k="shortTermGain">short term</Term> from{" "}
              <Term k="longTermGain">long term</Term> exactly.
            </Typography>
            <Steps
              items={[
                <>
                  On your computer, sign in at <b>us.etrade.com</b>.
                </>,
                <>
                  For your regular brokerage account: open <b>Accounts</b>, then{" "}
                  <b>Gains &amp; Losses</b>, choose the <b>Realized</b> view and the tax year, and
                  click the <b>download</b> icon (an arrow pointing down).
                </>,
                <>
                  For shares from work: open the <b>Stock Plan</b> account, then{" "}
                  <b>My Account › Gains &amp; Losses</b>, pick the tax year and choose{" "}
                  <b>Download › Download Expanded</b>. You get an Excel (.xlsx) file; choose it
                  below as it is. Its &ldquo;Adjusted Basis&rdquo; column has the correct price paid
                  for vested shares, which the lab uses.
                </>,
                <>Come back here, choose each file, check the list, and press Save.</>,
              ]}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              E*TRADE moves buttons around now and then; look for &ldquo;Gains &amp; Losses&rdquo;
              or &ldquo;Realized gains&rdquo;. Files from other brokers work too, as long as they
              have columns for the ticker, the date sold and the proceeds. A 1099-B spreadsheet from
              your broker&apos;s tax center usually does.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Also useful: your trade history
            </Typography>
            <Typography sx={{ mb: 1 }}>
              A list of buys and sells (in E*TRADE: <b>Accounts › Transactions</b>, pick the dates,
              then download). The lab uses the buys to spot <Term k="washSale">wash sales</Term>{" "}
              across accounts, and to work out the price paid for any sale that doesn&apos;t say. It
              matches sales to your oldest buys first, the way most brokers do.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Give it to the lab
            </Typography>
            <TaxImport />
          </CardContent>
        </Card>

        <Alert severity="info" variant="outlined">
          <Typography variant="subtitle2">Where your information goes</Typography>
          <Typography variant="body2">
            Nowhere outside your computer. The lab reads the file, saves each sale and buy (ticker,
            shares, dates and dollar amounts) in your own local database, and throws the file away.
            Importing the same file twice is safe: rows already saved are skipped.
          </Typography>
        </Alert>
      </Stack>
    </AppShell>
  );
}
