import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { listAlerts, loadBars, stockNotesCollection } from "@strategy-lab/db";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { TextLink } from "@/components/links";
import { checkAlertsNow, removeAlert } from "@/app/stocks/watch-actions";
import { getDb } from "@/lib/db";
import { day, money, signedPct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  const db = getDb();
  const [alerts, notes] = await Promise.all([
    listAlerts(db),
    stockNotesCollection(db).find({}).sort({ createdAt: -1 }).limit(30).toArray(),
  ]);
  const symbols = [...new Set(alerts.map((a) => a.symbol))];
  const now = new Date();
  const from = new Date(now.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);
  const bars = symbols.length
    ? await loadBars(db, symbols, { from, to: now.toISOString().slice(0, 10) }, now)
    : {};
  const last = (s: string) => bars[s]?.at(-1);
  const active = alerts.filter((a) => a.status === "active");
  const hit = alerts.filter((a) => a.status === "triggered");

  return (
    <AppShell>
      <Stack spacing={3}>
        <Stack direction="row" sx={{ alignItems: "flex-end", gap: 2, flexWrap: "wrap" }}>
          <div style={{ flexGrow: 1 }}>
            <Typography variant="h1">Watchlist</Typography>
            <Typography color="text.secondary">
              Your price alerts and the notes you&apos;ve pinned to charts.
            </Typography>
          </div>
          <ActionButton variant="outlined" action={checkAlertsNow} doneLabel="Checked">
            Check against latest prices
          </ActionButton>
        </Stack>
        <PageExplainer>
          set an alert on any stock&apos;s page (“Alerts and notes”). Each evening, after new prices
          download, the lab checks every waiting alert against that day&apos;s closing price. When
          one is hit it shows at the top of the Today page. Stocks with an alert get their prices
          refreshed every evening even if they aren&apos;t on My stocks.
        </PageExplainer>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Waiting ({active.length})
            </Typography>
            {active.length === 0 ? (
              <Alert severity="info">
                No alerts yet. Open a stock from <TextLink href="/research">Research</TextLink> or{" "}
                <TextLink href="/stocks">My stocks</TextLink> and add one under “Alerts and notes”.
              </Alert>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Stock</TableCell>
                    <TableCell>Alert when it closes</TableCell>
                    <TableCell align="right">Last close</TableCell>
                    <TableCell align="right">Still to go</TableCell>
                    <TableCell>Why</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {active.map((a) => {
                    const b = last(a.symbol);
                    return (
                      <TableRow key={a._id.toHexString()}>
                        <TableCell>
                          <TextLink href={`/stocks/${a.symbol}`}>{a.symbol}</TextLink>
                        </TableCell>
                        <TableCell>
                          {a.direction} {money(a.price)}
                        </TableCell>
                        <TableCell align="right">
                          {b ? `${money(b.c)} (${day(b.date)})` : "—"}
                        </TableCell>
                        <TableCell align="right">
                          {b ? signedPct(a.price / b.c - 1) : "—"}
                        </TableCell>
                        <TableCell>{a.note ?? ""}</TableCell>
                        <TableCell align="right">
                          <ActionButton
                            size="small"
                            color="inherit"
                            action={removeAlert.bind(null, a._id.toHexString())}
                          >
                            Delete
                          </ActionButton>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {hit.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Hit
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Stock</TableCell>
                    <TableCell>Alert</TableCell>
                    <TableCell>Hit on</TableCell>
                    <TableCell align="right">Close that day</TableCell>
                    <TableCell>Why</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {hit.map((a) => (
                    <TableRow key={a._id.toHexString()}>
                      <TableCell>
                        <TextLink href={`/stocks/${a.symbol}`}>{a.symbol}</TextLink>
                      </TableCell>
                      <TableCell>
                        closes {a.direction} {money(a.price)}
                      </TableCell>
                      <TableCell>
                        {day(a.triggeredDate)}{" "}
                        {!a.seenAt && <Chip size="small" color="warning" label="New" />}
                      </TableCell>
                      <TableCell align="right">{money(a.triggeredClose)}</TableCell>
                      <TableCell>{a.note ?? ""}</TableCell>
                      <TableCell align="right">
                        <ActionButton
                          size="small"
                          color="inherit"
                          action={removeAlert.bind(null, a._id.toHexString())}
                        >
                          Delete
                        </ActionButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Recent notes
            </Typography>
            {notes.length === 0 ? (
              <Typography color="text.secondary">
                No notes yet. Add them under “Alerts and notes” on any stock&apos;s page; they show
                as dots on its chart.
              </Typography>
            ) : (
              <Table size="small">
                <TableBody>
                  {notes.map((n) => (
                    <TableRow key={n._id.toHexString()}>
                      <TableCell sx={{ width: 90 }}>
                        <TextLink href={`/stocks/${n.symbol}`}>{n.symbol}</TextLink>
                      </TableCell>
                      <TableCell sx={{ width: 130 }}>{day(n.date)}</TableCell>
                      <TableCell sx={{ whiteSpace: "pre-wrap" }}>{n.text}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </Stack>
    </AppShell>
  );
}
