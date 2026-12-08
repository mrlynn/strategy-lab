import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listBrokerAccounts, listHoldings } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { HoldingsImport } from "@/components/holdings/HoldingsImport";
import { TextLink } from "@/components/links";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const STEPS: React.ReactNode[] = [
  <>
    On your computer (the phone app can&apos;t download files), sign in at <b>us.etrade.com</b>.
  </>,
  <>
    Open <b>Accounts</b> in the top menu, then <b>Portfolios</b>. That&apos;s the page that lists
    each stock you own with its quantity and price paid.
  </>,
  <>
    At the top, pick the account you want, or <b>All accounts</b> to get everything in one file. Any
    view of the table works, as long as it shows <b>Symbol</b>, <b>Qty</b> and <b>Price Paid</b>{" "}
    (the standard views do).
  </>,
  <>
    Click the <b>download</b> icon (a small arrow pointing down) at the top right of the positions
    table, and choose the spreadsheet or CSV option if it asks. E*TRADE saves a file usually named{" "}
    <b>PortfolioDownload.csv</b> to your Downloads folder.
  </>,
  <>
    Come back here, press <b>Choose the downloaded file</b>, check the list the lab shows you, and
    press <b>Save</b>.
  </>,
];

export default async function ImportHoldingsPage() {
  const db = getDb();
  const [accounts, holdings] = await Promise.all([listBrokerAccounts(db), listHoldings(db)]);
  const existing = [
    ...new Set([...accounts.map((a) => a.name), ...holdings.map((h) => h.account)]),
  ];
  return (
    <AppShell>
      <Stack spacing={3} sx={{ maxWidth: 900 }}>
        <Stack spacing={1}>
          <Typography variant="h1">Import from E*TRADE</Typography>
          <Typography color="text.secondary">
            E*TRADE can download your portfolio as a spreadsheet file. Give that file to the lab and
            it learns what you own: how many shares of each stock and what you paid. Do it again
            whenever you buy or sell, and the lab updates to match.{" "}
            <TextLink href="/holdings">Back to what you own</TextLink>
          </Typography>
        </Stack>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              1. Download the file from E*TRADE
            </Typography>
            <Stack component="ol" spacing={1} sx={{ pl: 2.5, my: 0 }}>
              {STEPS.map((s, i) => (
                <Typography key={i} component="li" variant="body1">
                  {s}
                </Typography>
              ))}
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              E*TRADE moves buttons around now and then. If you can&apos;t find the download icon,
              look for “Download” or “Export” near the list of positions. If it gives you an Excel
              file instead of CSV, open it in Numbers or Excel and export it as CSV. Files from
              other brokers or your own spreadsheet work too, as long as there&apos;s a column for
              the ticker and one for the number of shares.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Shares from work (a stock plan account)
            </Typography>
            <Typography sx={{ mb: 1 }}>
              Shares your employer gives you (RSUs) or lets you buy at a discount (ESPP) sit in a
              separate <b>Stock Plan</b> account with its own download:
            </Typography>
            <Stack component="ol" spacing={1} sx={{ pl: 2.5, my: 0 }}>
              <Typography component="li">
                In E*TRADE, open the <b>Stock Plan</b> account, then <b>Holdings</b>, and choose{" "}
                <b>View by status</b>.
              </Typography>
              <Typography component="li">
                Click <b>Download</b>, then <b>Download expanded</b>. You get an Excel file with a
                tab for each kind of share, such as “Restricted Stock” and “ESPP”.
              </Typography>
              <Typography component="li">
                Open it in Numbers, Excel or Google Sheets and save each tab you have as its own CSV
                file (Google Sheets: File › Download › CSV saves the tab you&apos;re looking at).
              </Typography>
              <Typography component="li">
                Import each CSV below. The lab counts only shares that are yours to sell now;
                unvested shares are listed but left out. For RSUs, the price paid is the share price
                on the day they vested, which is also what taxes treat as your cost.
              </Typography>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              2. Give it to the lab
            </Typography>
            <HoldingsImport existingAccounts={existing} />
          </CardContent>
        </Card>

        <Alert severity="info" variant="outlined">
          <Typography variant="subtitle2">Where your information goes</Typography>
          <Typography variant="body2">
            Nowhere outside your computer. The lab reads the file, saves the holdings (ticker,
            shares, price paid, account name and cash) in your own local database, and throws the
            file away. Long account numbers are cut to their last four digits. The lab never signs
            in to E*TRADE, can&apos;t see your password, and can&apos;t trade. The file itself stays
            in your Downloads folder; delete it when you&apos;re done if you like.
          </Typography>
        </Alert>
      </Stack>
    </AppShell>
  );
}
