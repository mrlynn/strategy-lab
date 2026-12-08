import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  jobsCollection,
  listFollowedPoliticians,
  listPoliticianTrades,
  listPoliticians,
  politicianDataStatus,
} from "@strategy-lab/db";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { ChipLink, TextLink } from "@/components/links";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, int, money, signedPct } from "@/lib/format";
import { nyDate } from "@/lib/ny";
import { CHAMBER_LABEL, OWNER_LABEL, TYPE_LABEL, placeLabel, withWhatIfs } from "@/lib/politicians";
import { checkForReports, followAction, unfollowAction } from "./actions";

export const dynamic = "force-dynamic";

const daysAgo = (n: number) => {
  const d = new Date(`${nyDate()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

type Search = { show?: string; chamber?: string };

export default async function PoliticiansPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const show = sp.show === "all" ? "all" : sp.show === "following" ? "following" : "buys";
  const chamber = sp.chamber === "house" || sp.chamber === "senate" ? sp.chamber : undefined;
  const db = getDb();
  const [status, followed, people, job] = await Promise.all([
    politicianDataStatus(db),
    listFollowedPoliticians(db),
    listPoliticians(db, { sinceDisclosed: daysAgo(365) }),
    jobsCollection(db).findOne(
      { type: "refresh-politicians", status: { $in: ["queued", "running"] } },
      { sort: { createdAt: -1 } },
    ),
  ]);
  const followedKeys = followed.map((f) => f.memberKey);
  const trades = await listPoliticianTrades(db, {
    disclosedFrom: daysAgo(60),
    ...(chamber ? { chamber } : {}),
    // "Purchases" means stock and fund purchases; bonds, options and private deals are under "All trades".
    ...(show === "buys" ? { types: ["buy"], copyableOnly: true } : {}),
    ...(show === "following" ? { memberKeys: followedKeys } : {}),
    limit: 150,
  });
  const rows = await withWhatIfs(trades);
  const href = (patch: Search) => {
    const q = new URLSearchParams({
      ...(show !== "buys" ? { show } : {}),
      ...(chamber ? { chamber } : {}),
      ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v)),
    });
    for (const [k, v] of Object.entries(patch)) if (!v) q.delete(k);
    const s = q.toString();
    return s ? `/politicians?${s}` : "/politicians";
  };
  const busy = !!job;

  return (
    <AppShell>
      <AutoRefresh active={busy} ms={4000} />
      <Stack spacing={3}>
        <Stack direction="row" sx={{ alignItems: "flex-end", gap: 2, flexWrap: "wrap" }}>
          <div style={{ flexGrow: 1 }}>
            <Typography variant="h1">What politicians trade</Typography>
            <Typography color="text.secondary">
              Stock trades that members of Congress report, and what copying them would have done.
            </Typography>
          </div>
          <ActionButton
            variant="outlined"
            action={checkForReports.bind(null, undefined)}
            disabled={busy}
            doneLabel="Checking…"
          >
            Check for new reports
          </ActionButton>
        </Stack>

        <PageExplainer>
          by law (the <Term k="stockAct">STOCK Act</Term>), members of Congress must report every
          stock trade over $1,000, theirs or their family&apos;s, within 45 days. The lab downloads
          those public reports from the House and Senate each evening. Two catches: reports arrive
          weeks after the trade (see <Term k="reportDelay">reporting delay</Term>), and they give a{" "}
          <Term k="amountRange">dollar range</Term>, not the exact amount. So every “what if I
          copied this” here buys on the day the report went public, never on the day they traded.
          This shows what people reported; it isn&apos;t advice to copy anyone.
        </PageExplainer>

        {busy && (
          <Alert severity="info">
            Downloading reports: {job.progress?.message ?? "starting"}
            {job.progress ? ` (${Math.round(job.progress.percent)}%)` : ""}. The first download
            reads a couple of thousand reports and can take 20 to 40 minutes; after that it&apos;s a
            minute or two each evening.
          </Alert>
        )}
        {!busy && status.trades === 0 && (
          <Alert severity="info">
            No reports downloaded yet. Press “Check for new reports” to fetch this year&apos;s and
            last year&apos;s. The worker (npm run dev) has to be running.
          </Alert>
        )}
        {status.lastError && <Alert severity="warning">Last download: {status.lastError}</Alert>}

        {followed.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                People you follow
              </Typography>
              <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                {followed.map((f) => (
                  <ChipLink
                    key={f.memberKey}
                    label={f.memberName}

                    href={`/politicians/${f.memberKey}`}
                  />
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1 }}>
              <Typography variant="h2" sx={{ flexGrow: 1 }}>
                Reported in the last 60 days
              </Typography>
              <ChipLink
                label="Stock purchases"

                href={href({ show: "" })}
                color={show === "buys" ? "primary" : "default"}
              />
              <ChipLink
                label="All trades"

                href={href({ show: "all" })}
                color={show === "all" ? "primary" : "default"}
              />
              {followed.length > 0 && (
                <ChipLink
                  label="People I follow"

                  href={href({ show: "following" })}
                  color={show === "following" ? "primary" : "default"}
                />
              )}
              <ChipLink
                label="House"
                variant="outlined"

                href={href({ chamber: chamber === "house" ? "" : "house" })}
                color={chamber === "house" ? "primary" : "default"}
              />
              <ChipLink
                label="Senate"
                variant="outlined"

                href={href({ chamber: chamber === "senate" ? "" : "senate" })}
                color={chamber === "senate" ? "primary" : "default"}
              />
            </Stack>
            {rows.length === 0 ? (
              <Typography color="text.secondary">Nothing reported in this view yet.</Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Made public</TableCell>
                    <TableCell>Who</TableCell>
                    <TableCell>What</TableCell>
                    <TableCell>Stock</TableCell>
                    <TableCell>
                      <Term k="amountRange">Amount</Term>
                    </TableCell>
                    <TableCell>
                      <Term k="reportDelay">Traded</Term>
                    </TableCell>
                    <TableCell>
                      <Term k="tradeOwner">Account</Term>
                    </TableCell>
                    <TableCell align="right">
                      <Term k="copyTrade">$1,000 copied is now</Term>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map(({ id, trade: t, whatIf }) => (
                    <TableRow key={id}>
                      <TableCell>{day(t.disclosedDate)}</TableCell>
                      <TableCell>
                        <TextLink href={`/politicians/${t.memberKey}`}>{t.memberName}</TextLink>
                        <Typography variant="caption" color="text.secondary" component="div">
                          {CHAMBER_LABEL[t.chamber]} {placeLabel(t.chamber, t.state)}
                        </Typography>
                      </TableCell>
                      <TableCell>{TYPE_LABEL[t.type]}</TableCell>
                      <TableCell>
                        {t.symbol && t.copyable ? (
                          <TextLink href={`/stocks/${t.symbol}`}>{t.symbol}</TextLink>
                        ) : (
                          (t.symbol ?? "")
                        )}
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          component="div"
                          sx={{ maxWidth: 260 }}
                        >
                          {t.assetName}
                          {t.assetType && t.assetType !== "Stock" ? ` (${t.assetType})` : ""}
                        </Typography>
                      </TableCell>
                      <TableCell>{t.amountText}</TableCell>
                      <TableCell>
                        {day(t.tradeDate)}
                        <Typography variant="caption" color="text.secondary" component="div">
                          {t.lateDays} days before
                        </Typography>
                      </TableCell>
                      <TableCell>{OWNER_LABEL[t.owner]}</TableCell>
                      <TableCell align="right">
                        {whatIf?.fromDisclosure ? (
                          <>
                            {money(whatIf.fromDisclosure.value, 0)}{" "}
                            <Typography
                              component="span"
                              variant="body2"
                              color={
                                whatIf.fromDisclosure.change >= 0 ? "success.main" : "error.main"
                              }
                            >
                              ({signedPct(whatIf.fromDisclosure.change)})
                            </Typography>
                          </>
                        ) : whatIf ? (
                          <Typography variant="caption" color="text.secondary">
                            Buys at the next open
                          </Typography>
                        ) : (
                          ""
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
              “$1,000 copied” buys at the market open after the report went public and values it at
              the latest close, dividends included. A blank means the lab has no prices for that
              ticker yet (they download each evening for recent purchases and for people you
              follow), or it isn&apos;t a stock or fund.
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Who trades the most (past 12 months)
            </Typography>
            {people.length === 0 ? (
              <Typography color="text.secondary">No reports yet.</Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Who</TableCell>
                    <TableCell align="right">Trades</TableCell>
                    <TableCell align="right">Buys</TableCell>
                    <TableCell align="right">Sells</TableCell>
                    <TableCell align="right">
                      <Term k="reportDelay">Typical delay</Term>
                    </TableCell>
                    <TableCell>Most traded</TableCell>
                    <TableCell>Last report</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {people.slice(0, 40).map((p) => (
                    <TableRow key={p.memberKey}>
                      <TableCell>
                        <TextLink href={`/politicians/${p.memberKey}`}>{p.memberName}</TextLink>
                        <Typography variant="caption" color="text.secondary" component="div">
                          {CHAMBER_LABEL[p.chamber]} {placeLabel(p.chamber, p.state)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{int(p.trades)}</TableCell>
                      <TableCell align="right">{int(p.buys)}</TableCell>
                      <TableCell align="right">{int(p.sells)}</TableCell>
                      <TableCell align="right">
                        {p.medianLateDays == null ? "—" : `${p.medianLateDays} days`}
                      </TableCell>
                      <TableCell>{p.topSymbols.join(", ")}</TableCell>
                      <TableCell>{day(p.lastDisclosed)}</TableCell>
                      <TableCell align="right">
                        {p.followed ? (
                          <ActionButton
                            size="small"
                            color="inherit"
                            action={unfollowAction.bind(null, p.memberKey)}
                          >
                            Unfollow
                          </ActionButton>
                        ) : (
                          <ActionButton size="small" action={followAction.bind(null, p.memberKey)}>
                            Follow
                          </ActionButton>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Typography variant="body2" color="text.secondary">
          {int(status.trades)} trade lines from {int(status.filings)} reports
          {status.fromYear ? ` since ${status.fromYear}` : ""}.{" "}
          {status.paperFilings > 0 &&
            `${int(status.paperFilings)} reports were filed on paper and can't be read automatically; they're linked on each person's page. `}
          {status.lastRunAt && `Last checked ${status.lastRunAt.toLocaleString("en-US")}. `}
          Sources: the House Clerk (disclosures-clerk.house.gov) and the Senate&apos;s eFD site
          (efdsearch.senate.gov), for personal, non-commercial use.
        </Typography>
      </Stack>
    </AppShell>
  );
}
