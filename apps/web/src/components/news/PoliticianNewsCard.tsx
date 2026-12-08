import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import { TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { day } from "@/lib/format";
import type { TradeWithNews } from "@/lib/news";
import { NewsList } from "./NewsList";
import { Cited } from "./NewsRollupCard";

/**
 * On a stock's page: for each politician's trade, what was in the news in
 * the weeks before. Helps answer "why might they have bought it then?"
 */
export function PoliticianNewsCard({
  symbol,
  trades,
  aiNote,
  itemIds,
}: {
  symbol: string;
  trades: TradeWithNews[];
  aiNote: string | null;
  itemIds: string[];
}) {
  if (!trades.length) return null;
  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h2" data-jump-label="News around politicians' trades" gutterBottom>
              Why might politicians be trading {symbol}?
            </Typography>
            <Typography variant="body2" color="text.secondary">
              What was in the news in the six weeks before each reported trade. Nobody outside knows
              their reasons: they may have used public news like this, an adviser may trade for
              them, and <Term k="stockAct">reports</Term> arrive weeks after the trade.
            </Typography>
          </Box>
          {aiNote && (
            <Box
              sx={{
                p: 2,
                borderRadius: "12px",
                bgcolor: "rgba(var(--mui-palette-primary-mainChannel) / 0.06)",
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <AutoAwesome fontSize="small" color="primary" />
                <Typography variant="subtitle2">The AI&apos;s take</Typography>
              </Stack>
              <Typography variant="body2">
                <Cited text={aiNote} itemIds={itemIds} />
              </Typography>
            </Box>
          )}
          {trades.map((t) => (
            <Box key={`${t.memberKey}-${t.tradeDate}-${t.type}`}>
              <Stack
                direction="row"
                sx={{ flexWrap: "wrap", gap: 1, alignItems: "center", mb: 0.5 }}
              >
                <Chip
                  size="small"
                  color={t.type === "buy" ? "success" : "error"}
                  label={t.type === "buy" ? "Bought" : "Sold"}
                />
                <Typography variant="subtitle2">
                  <TextLink href={`/politicians/${t.memberKey}`}>{t.who}</TextLink> on{" "}
                  {day(t.tradeDate)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t.amountText} · made public {day(t.disclosedDate)}
                </Typography>
              </Stack>
              <Box
                sx={{ pl: { sm: 1.5 }, borderLeft: { sm: "2px solid var(--mui-palette-divider)" } }}
              >
                <NewsList
                  items={t.items}
                  filters={false}
                  anchors={false}
                  initial={4}
                  emptyText={`No ${symbol} news or filings on file from the six weeks before this trade.`}
                />
              </Box>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
