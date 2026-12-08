import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import type { TradeView } from "@/lib/politician-filters";
import { TradesTable } from "./TradesTable";

/** On a stock's page: members of Congress who reported trading it. */
export function PoliticianTradesCard({ symbol, trades }: { symbol: string; trades: TradeView[] }) {
  if (!trades.length) return null;
  return (
    <Card>
      <CardContent sx={{ pb: 0 }}>
        <Typography variant="h2" gutterBottom>
          Politicians who reported trading {symbol}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          From public <Term k="stockAct">STOCK Act reports</Term>, newest first. Reports arrive
          weeks after the trade and give a dollar range, not the price, so the price shown is that
          day&apos;s close. Tap a row for details. More on the{" "}
          <TextLink href="/politicians">politicians page</TextLink>.
        </Typography>
      </CardContent>
      <Box sx={{ overflowX: "auto", pb: 1 }}>
        <TradesTable rows={trades} mode="stock" />
      </Box>
    </Card>
  );
}
