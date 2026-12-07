import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { readyMyStockSymbols } from "@strategy-lab/db";
import { parseTickers } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { CompareTool, type CompareToolData } from "@/components/compare/CompareTool";
import { PageExplainer } from "@/components/PageExplainer";
import { getDb } from "@/lib/db";
import { COMPARE_FUNDS, alignCloses, loadAdjusted } from "@/lib/prices";

export const dynamic = "force-dynamic";

const LABELS = new Map(COMPARE_FUNDS.map((f) => [f.symbol, f.label]));

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ symbols?: string }>;
}) {
  const asked = (await searchParams).symbols;
  let symbols = asked ? parseTickers(asked).symbols.slice(0, 10) : [];
  if (!asked) {
    const mine = await readyMyStockSymbols(getDb());
    symbols = [...mine.slice(0, 4), "SPY"];
  }
  const adjusted = await loadAdjusted([...symbols, "SPY"]);
  const have = symbols.filter((s) => adjusted.has(s));
  const dates = [...new Set(have.flatMap((s) => adjusted.get(s)!.dates))].sort();
  const spy = adjusted.get("SPY");
  const data: CompareToolData = {
    dates,
    lines: have.map((s) => ({
      symbol: s,
      label: LABELS.get(s) ?? s,
      closes: alignCloses(adjusted.get(s)!, dates),
    })),
    spy: spy ? alignCloses(spy, dates) : null,
    missing: symbols.filter((s) => !adjusted.has(s)),
  };

  return (
    <AppShell>
      <Stack spacing={3}>
        <div>
          <Typography variant="h1">Compare stocks</Typography>
          <Typography color="text.secondary">
            Put any tickers side by side: how much they grew, how rough the ride was, and whether
            they tend to move together.
          </Typography>
        </div>
        <PageExplainer>
          type tickers to add them, click × to drop one. The page address keeps your list, so you
          can bookmark a comparison. Everything uses prices with dividends reinvested, and looks
          back, not forward.
        </PageExplainer>
        <CompareTool data={data} symbols={symbols} />
      </Stack>
    </AppShell>
  );
}
