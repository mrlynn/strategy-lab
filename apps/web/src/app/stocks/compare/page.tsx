import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { readyMyStockSymbols } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { TextLink } from "@/components/links";
import { CompareExplorer, type CompareData } from "@/components/stocks/CompareExplorer";
import { getDb } from "@/lib/db";
import { COMPARE_FUNDS, alignCloses, loadAdjusted } from "@/lib/prices";

export const dynamic = "force-dynamic";

const MARKET_FUNDS = COMPARE_FUNDS.filter((f) => f.group === "Whole market");

export default async function CompareStocksPage() {
  const mine = await readyMyStockSymbols(getDb());
  const adjusted = await loadAdjusted([...mine, ...MARKET_FUNDS.map((f) => f.symbol)]);
  const dates = [...new Set([...adjusted.values()].flatMap((s) => s.dates))].sort();
  const data: CompareData = {
    dates,
    stocks: mine
      .filter((s) => adjusted.has(s))
      .map((s) => ({ symbol: s, label: s, closes: alignCloses(adjusted.get(s)!, dates) })),
    funds: MARKET_FUNDS.filter((f) => adjusted.has(f.symbol)).map((f) => ({
      ...f,
      closes: alignCloses(adjusted.get(f.symbol)!, dates),
    })),
  };

  return (
    <AppShell>
      <Stack spacing={3}>
        <div>
          <Typography variant="h1">My stocks side by side</Typography>
          <Typography color="text.secondary">
            How much each of your stocks rose or fell, in percent, next to market funds over the
            same days. The table ranks them by return and shows the start and end prices; check the
            worst drop too.
          </Typography>
        </div>
        {data.stocks.length === 0 ? (
          <Alert severity="info">
            No stocks with prices yet. <TextLink href="/stocks">Add some on My stocks</TextLink>.
          </Alert>
        ) : (
          <Card>
            <CardContent>
              <CompareExplorer data={data} />
            </CardContent>
          </Card>
        )}
        <Typography variant="body2" color="text.secondary">
          A stock that listed after the start of the range starts its line on its first day of
          trading. Dividends count as reinvested. Click a stock&apos;s name on{" "}
          <TextLink href="/stocks">My stocks</TextLink> to see it on its own with indicators.
        </Typography>
      </Stack>
    </AppShell>
  );
}
