import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  jobsCollection,
  listFollowedPoliticians,
  listPoliticians,
  type PeopleSort,
  politicianDataStatus,
  profileFor,
  searchPoliticianTrades,
  type TradeSort,
} from "@strategy-lab/db";
import { FlaskIllustration } from "@/components/brand/FlaskIllustration";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { CardLink } from "@/components/links";
import { PersonAvatar } from "@/components/politicians/PersonBits";
import { PoliticianExplorer, type Paged } from "@/components/politicians/PoliticianExplorer";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { int } from "@/lib/format";
import { nyDate } from "@/lib/ny";
import { PERIODS, parseFilters, periodStart } from "@/lib/politician-filters";
import { tradeViews } from "@/lib/politicians";
import type { PoliticianSummary } from "@strategy-lab/shared";
import { checkForReports } from "./actions";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function PoliticiansPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const f = parseFilters(await searchParams);
  const db = getDb();
  const since = periodStart(f.period, nyDate());
  const [status, followed, job] = await Promise.all([
    politicianDataStatus(db),
    listFollowedPoliticians(db),
    jobsCollection(db).findOne(
      { type: "refresh-politicians", status: { $in: ["queued", "running"] } },
      { sort: { createdAt: -1 } },
    ),
  ]);
  const memberKeys = f.following ? followed.map((p) => p.memberKey) : undefined;
  const common = {
    ...(f.q ? { q: f.q } : {}),
    ...(f.chamber ? { chamber: f.chamber } : {}),
    ...(f.party ? { party: f.party } : {}),
    ...(memberKeys ? { memberKeys } : {}),
  };

  let trades: Paged<Awaited<ReturnType<typeof tradeViews>>[number]> | undefined;
  let people: Paged<PoliticianSummary> | undefined;
  if (f.view === "people") {
    const all = await listPoliticians(db, {
      ...common,
      ...(since ? { sinceDisclosed: since } : {}),
      sort: (f.sort || "trades") as PeopleSort,
    });
    const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    const page = Math.min(f.page, pages);
    people = {
      rows: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      total: all.length,
      page,
      pageSize: PAGE_SIZE,
    };
  } else {
    const found = await searchPoliticianTrades(db, {
      ...common,
      ...(f.side !== "all" ? { side: f.side } : {}),
      ...(since ? { disclosedFrom: since } : {}),
      ...(f.min ? { minAmount: f.min } : {}),
      stocksOnly: !f.everything,
      ...(f.sort ? { sort: f.sort as TradeSort } : {}),
      dir: f.dir,
      page: f.page,
      pageSize: PAGE_SIZE,
    });
    trades = { ...found, rows: await tradeViews(found.rows) };
  }
  const followedProfiles = await Promise.all(
    followed.map(async (p) => {
      const profile = await profileFor(db, p.memberKey);
      return {
        ...p,
        party: profile?.party,
        photoId: profile?.photo ? profile.bioguide : undefined,
      };
    }),
  );
  const busy = !!job;
  const periodLabel = PERIODS.find((p) => p.value === f.period)!.label.toLowerCase();

  return (
    <AppShell>
      <AutoRefresh active={busy} ms={4000} />
      <Stack spacing={3}>
        <PageHeader
          title="What politicians trade"
          subtitle="Stock trades that members of Congress report, and what copying them would have done."
          actions={
            <ActionButton
              variant="outlined"
              action={checkForReports.bind(null, undefined)}
              disabled={busy}
              doneLabel="Checking…"
            >
              Check for new reports
            </ActionButton>
          }
        />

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
        {status.lastError && <Alert severity="warning">Last download: {status.lastError}</Alert>}

        {status.trades === 0 ? (
          <Card>
            <CardContent>
              <Stack spacing={1.5} sx={{ alignItems: "center", textAlign: "center", py: 6 }}>
                <FlaskIllustration scene={busy ? "brewing" : "empty"} size={112} />
                <Typography variant="h2">
                  {busy ? "Your first download is on its way" : "No reports downloaded yet"}
                </Typography>
                <Typography color="text.secondary" sx={{ maxWidth: 520 }}>
                  {busy
                    ? "Trades appear here as reports are read. You can leave this page open; it updates by itself."
                    : "Fetch this year's and last year's reports from the House and Senate. The first time takes 20 to 40 minutes, and the worker (npm run dev) has to be running."}
                </Typography>
                {!busy && (
                  <ActionButton
                    variant="contained"
                    action={checkForReports.bind(null, undefined)}
                    doneLabel="Started"
                  >
                    Download reports
                  </ActionButton>
                )}
              </Stack>
            </CardContent>
          </Card>
        ) : (
          <>
            {followedProfiles.length > 0 && (
              <Box>
                <Typography variant="overline" color="text.secondary">
                  People you follow
                </Typography>
                <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", mt: 0.5 }}>
                  {followedProfiles.map((p) => (
                    <Card key={p.memberKey} sx={{ borderRadius: 999 }}>
                      <CardLink
                        href={`/politicians/${p.memberKey}`}
                        sx={{ pl: 0.75, pr: 2, py: 0.75 }}
                      >
                        <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                          <PersonAvatar
                            name={p.memberName}
                            party={p.party}
                            photoId={p.photoId}
                            size={28}
                          />
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {p.memberName}
                          </Typography>
                        </Stack>
                      </CardLink>
                    </Card>
                  ))}
                </Stack>
              </Box>
            )}
            <PoliticianExplorer
              mode="all"
              base="/politicians"
              filters={f}
              {...(trades ? { trades } : {})}
              {...(people ? { people } : {})}
              followingCount={followed.length}
              periodLabel={f.period === "all" ? "" : `reported ${periodLabel}`}
            />
          </>
        )}

        <Typography variant="body2" color="text.secondary">
          {int(status.trades)} trade lines from {int(status.filings)} reports
          {status.fromYear ? ` since ${status.fromYear}` : ""}.{" "}
          {status.paperFilings > 0 &&
            `${int(status.paperFilings)} reports were filed on paper and can't be read automatically; they're linked on each person's page. `}
          {status.lastRunAt && `Last checked ${status.lastRunAt.toLocaleString("en-US")}. `}
          Sources: the House Clerk (disclosures-clerk.house.gov) and the Senate&apos;s eFD site
          (efdsearch.senate.gov), for personal, non-commercial use. Party from the public
          congress-legislators list. Official photos from the Government Publishing Office (public
          domain, via the unitedstates/images project), stored on this computer; initials when
          there&apos;s no photo.
        </Typography>
      </Stack>
    </AppShell>
  );
}
