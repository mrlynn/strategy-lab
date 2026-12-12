import { getDesk } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { MarketWatch } from "@/components/market-watch/MarketWatch";
import { getDb } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function MarketWatchPage() {
  const desk = await getDesk(getDb()).catch(() => null);
  return (
    <AppShell>
      <MarketWatch initialWatch={desk?.watch ?? ["AAPL", "MSFT", "NVDA"]} />
    </AppShell>
  );
}
