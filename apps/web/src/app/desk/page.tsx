import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { getDesk, listDayTrades, listHoldings, toDayTrade } from "@strategy-lab/db";
import { FREE_FEED_NOTE, parseTickers, tradingDate } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { TradingDesk } from "@/components/live/TradingDesk";
import { TextLink } from "@/components/links";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function DeskPage({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string }>;
}) {
  const { symbol } = await searchParams;
  const focus = parseTickers(symbol ?? "").symbols[0] ?? null;
  const db = getDb();
  const day = tradingDate(Date.now());
  const [desk, trades, holdings] = await Promise.all([
    getDesk(db),
    listDayTrades(db, day),
    listHoldings(db).catch(() => []),
  ]);
  // The biggest 20 positions are plenty for "what I own today".
  const byStock = new Map<string, number>();
  for (const h of holdings) byStock.set(h.symbol, (byStock.get(h.symbol) ?? 0) + h.shares);
  const owned = [...byStock]
    .filter(([s, n]) => n > 0 && /^[A-Z][A-Z0-9.-]{0,9}$/.test(s))
    .map(([s, shares]) => ({ symbol: s, shares }))
    .slice(0, 20);

  return (
    <AppShell wide>
      <Stack spacing={2.5}>
        <PageHeader
          title="Trading desk"
          subtitle="Minute charts, a live watchlist, position sizing and a daily loss limit, on one screen."
        />
        <PageExplainer>
          this is the screen day traders keep open during the session. Each chart shows today in 1,
          5 or 15-minute candles with <b>VWAP</b> (the orange line: the average price paid today).
          Charts with the link on all switch to the stock you click in the watchlist, so you can see
          the same stock up close and zoomed out. On the right, work out how many shares to buy from
          how much you&apos;re willing to lose, and set a daily loss limit that tells you when to
          stop. The app never places orders; find stocks to watch on the{" "}
          <TextLink href="/scanner">Scanner</TextLink>.
        </PageExplainer>
        <TradingDesk
          initial={desk}
          focusSymbol={focus}
          trades={trades.map(toDayTrade)}
          holdings={owned}
          sessionDay={day}
        />
        <Typography variant="caption" color="text.secondary">
          {FREE_FEED_NOTE} The paid extras pro platforms add (Level 2 order books, every
          exchange&apos;s volume, one-click orders) aren&apos;t included.
        </Typography>
      </Stack>
    </AppShell>
  );
}
