import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import type { PoliticianTradeDoc } from "@strategy-lab/db";
import { TextLink } from "@/components/links";
import { Term } from "@/components/Term";
import { day } from "@/lib/format";
import { CHAMBER_LABEL, OWNER_LABEL, TYPE_LABEL } from "@/lib/politicians";

/** On a stock's page: members of Congress who reported trading it. */
export function PoliticianTradesCard({
  symbol,
  trades,
}: {
  symbol: string;
  trades: PoliticianTradeDoc[];
}) {
  if (!trades.length) return null;
  return (
    <Card>
      <CardContent>
        <Typography variant="h2" gutterBottom>
          Politicians who reported trading {symbol}
        </Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          From public <Term k="stockAct">STOCK Act reports</Term>, newest first. Reports arrive
          weeks after the trade, and amounts are ranges. More on the{" "}
          <TextLink href="/politicians">politicians page</TextLink>.
        </Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Made public</TableCell>
              <TableCell>Who</TableCell>
              <TableCell>What</TableCell>
              <TableCell>Traded</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Account</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {trades.slice(0, 15).map((t) => (
              <TableRow key={t._id.toHexString()}>
                <TableCell>{day(t.disclosedDate)}</TableCell>
                <TableCell>
                  <TextLink href={`/politicians/${t.memberKey}`}>{t.memberName}</TextLink>{" "}
                  <Typography component="span" variant="caption" color="text.secondary">
                    {CHAMBER_LABEL[t.chamber]}
                  </Typography>
                </TableCell>
                <TableCell>{TYPE_LABEL[t.type]}</TableCell>
                <TableCell>{day(t.tradeDate)}</TableCell>
                <TableCell>{t.amountText}</TableCell>
                <TableCell>{OWNER_LABEL[t.owner]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
