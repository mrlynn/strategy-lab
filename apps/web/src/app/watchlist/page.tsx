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
import {
  describeAlert,
  listAlerts,
  loadBars,
  recentAlertEvents,
  stockNotesCollection,
} from "@strategy-lab/db";
import { EmptyState } from "@/components/EmptyState";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { TextLink } from "@/components/links";
import { checkAlertsNow, rearmAlertAction, removeAlert } from "@/app/stocks/watch-actions";
import { firedText, alertView } from "@/lib/alerts";
import { getDb } from "@/lib/db";
import { day, money, signedPct } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { phoneTableSx } from "@/components/phone-table";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  const db = getDb();
  const [alerts, notes, events] = await Promise.all([
    listAlerts(db),
    stockNotesCollection(db).find({}).sort({ createdAt: -1 }).limit(30).toArray(),
    recentAlertEvents(db, 15),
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
        <PageHeader
          title="Watchlist"
          subtitle="Your price alerts and the notes you've pinned to charts."
          actions={
            <ActionButton variant="outlined" action={checkAlertsNow} doneLabel="Checked">
              Check against latest prices
            </ActionButton>
          }
        />
        <PageExplainer>
          set an alert on any stock&apos;s page (“Alerts and notes”) or from the Scanner and Trading
          desk. <b>Live</b> alerts are checked about every 30 seconds while the market is open and
          pop up in the app the moment they go off (and as a system notification if you allow it).
          <b>At the close</b> alerts are checked each evening against the closing price. Either kind
          shows at the top of the Today page. Live checks run in the background worker, so the app
          has to be running; a live price alert the day missed still fires on the close.
        </PageExplainer>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Waiting ({active.length})
            </Typography>
            {active.length === 0 ? (
              <EmptyState compact scene="search" title="No alerts waiting">
                Open a stock from <TextLink href="/research">Research</TextLink> or{" "}
                <TextLink href="/stocks">My stocks</TextLink> and add one under “Alerts and notes”.
                The lab watches the price for you.
              </EmptyState>
            ) : (
              <Table size="small" sx={phoneTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>Stock</TableCell>
                    <TableCell>Alert when</TableCell>
                    <TableCell>Checked</TableCell>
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
                        <TableCell>{describeAlert(a).replace(/^\S+ /, "")}</TableCell>
                        <TableCell data-end>
                          <Chip
                            size="small"
                            variant="outlined"
                            color={a.when === "live" ? "success" : "default"}
                            label={a.when === "live" ? "Live" : "At the close"}
                          />
                        </TableCell>
                        <TableCell align="right" data-label="Last close">
                          {b ? `${money(b.c)} (${day(b.date)})` : "—"}
                        </TableCell>
                        <TableCell align="right" data-label="To go">
                          {b && (a.kind ?? "price") === "price"
                            ? signedPct(a.price / b.c - 1)
                            : "—"}
                        </TableCell>
                        <TableCell data-wide>{a.note ?? ""}</TableCell>
                        <TableCell align="right" data-end>
                          <ActionButton
                            size="small"
                            color="error"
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
              <Table size="small" sx={phoneTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>Stock</TableCell>
                    <TableCell>Alert</TableCell>
                    <TableCell>Went off</TableCell>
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
                      <TableCell>{describeAlert(a).replace(/^\S+ /, "")}</TableCell>
                      <TableCell data-wide>
                        {firedText(alertView(a))}{" "}
                        {!a.seenAt && <Chip size="small" color="warning" label="New" />}
                      </TableCell>
                      <TableCell data-wide>{a.note ?? ""}</TableCell>
                      <TableCell align="right" data-end sx={{ whiteSpace: "nowrap" }}>
                        <ActionButton
                          size="small"
                          action={rearmAlertAction.bind(null, a._id.toHexString())}
                          doneLabel="On again"
                        >
                          Turn back on
                        </ActionButton>
                        <ActionButton
                          size="small"
                          color="error"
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

        {events.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Recent pop-ups
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Everything that popped up lately: alerts, rule heads-ups and the daily loss limit.
                The <TextLink href="/alerts">Alerts</TextLink> page has more, and{" "}
                <TextLink href="/settings/notify">Notifications</TextLink> sends them to your phone.
              </Typography>
              <Table size="small" sx={phoneTableSx}>
                <TableBody>
                  {events.map((e) => (
                    <TableRow key={e._id.toHexString()}>
                      <TableCell sx={{ width: 150, whiteSpace: "nowrap" }}>
                        {e.at.toLocaleString("en-US", {
                          timeZone: "America/New_York",
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </TableCell>
                      <TableCell data-wide>
                        <b>{e.title}</b>
                        <Typography variant="body2" color="text.secondary">
                          {e.body}
                        </Typography>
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
              <EmptyState compact title="No notes yet">
                Add them under “Alerts and notes” on any stock&apos;s page; they show as dots on its
                chart.
              </EmptyState>
            ) : (
              <Table size="small" sx={phoneTableSx}>
                <TableBody>
                  {notes.map((n) => (
                    <TableRow key={n._id.toHexString()}>
                      <TableCell sx={{ width: 90 }}>
                        <TextLink href={`/stocks/${n.symbol}`}>{n.symbol}</TextLink>
                      </TableCell>
                      <TableCell sx={{ width: 130 }}>{day(n.date)}</TableCell>
                      <TableCell data-wide sx={{ whiteSpace: "pre-wrap" }}>
                        {n.text}
                      </TableCell>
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
