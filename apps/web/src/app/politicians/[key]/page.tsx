import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
  getPolitician,
  jobsCollection,
  listPoliticianFilings,
  profileFor,
  searchPoliticianTrades,
  type TradeSort,
} from "@strategy-lab/db";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { ChipLink, TextLink } from "@/components/links";
import { CopyChart } from "@/components/politicians/CopyChart";
import { CopyPotForm } from "@/components/politicians/CopyPotForm";
import { PartyBadge, PersonAvatar } from "@/components/politicians/PersonBits";
import { PoliticianExplorer } from "@/components/politicians/PoliticianExplorer";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { loadSettings } from "@/lib/settings";
import { day, int, money, pct, signedPct } from "@/lib/format";
import { nyDate } from "@/lib/ny";
import { parseFilters } from "@/lib/politician-filters";
import { CHAMBER_LABEL, copyTest, placeLabel, tradeViews } from "@/lib/politicians";
import { checkForReports, followAction, unfollowAction } from "../actions";

export const dynamic = "force-dynamic";

const SINCE: Record<string, { label: string; years: number | null }> = {
  "1y": { label: "Past year", years: 1 },
  "2y": { label: "Past 2 years", years: 2 },
  all: { label: "Everything downloaded", years: null },
};

export default async function PoliticianPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { key } = await params;
  const sp = await searchParams;
  const f = parseFilters(sp);
  const db = getDb();
  const person = await getPolitician(db, key);
  if (!person) notFound();
  const sinceKey = typeof sp.since === "string" && SINCE[sp.since] ? sp.since : "1y";
  const includeFamily = sp.family !== "no";
  const today = nyDate();
  const years = SINCE[sinceKey]!.years;
  const since = years ? `${Number(today.slice(0, 4)) - years}${today.slice(4)}` : "2000-01-01";

  const [found, filings, job, test, profile] = await Promise.all([
    searchPoliticianTrades(db, {
      memberKeys: [key],
      ...(f.q ? { q: f.q } : {}),
      ...(f.side !== "all" ? { side: f.side } : {}),
      ...(f.min ? { minAmount: f.min } : {}),
      ...(f.sort ? { sort: f.sort as TradeSort } : {}),
      dir: f.dir,
      page: f.page,
      pageSize: 25,
    }),
    listPoliticianFilings(db, { memberKey: key }),
    jobsCollection(db).findOne({
      type: "refresh-politicians",
      status: { $in: ["queued", "running"] },
    }),
    copyTest([key], { since, perBuy: 1000, includeFamily }),
    profileFor(db, key),
  ]);
  const photoCredit = profile?.photo?.attribution;
  const trades = { ...found, rows: await tradeViews(found.rows) };
  const unreadable = filings.filter((f) => f.status !== "parsed");
  const r = test?.disclosed;
  const t = test?.traded;
  const points =
    r && t
      ? r.curve.map((c, i) => ({
          date: c.date,
          copied: c.equity,
          matched: c.matched,
          theirTiming: t.curve[i]?.equity ?? c.equity,
        }))
      : [];
  // Copy-test settings; the trade list keeps its own search in the URL alongside.
  const copySettings = {
    ...(sinceKey !== "1y" ? { since: sinceKey } : {}),
    ...(!includeFamily ? { family: "no" } : {}),
  };
  const q = (patch: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string") p.set(k, v);
    for (const [k, v] of Object.entries(patch)) p.set(k, v);
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    const s = p.toString();
    return `/politicians/${key}${s ? `?${s}` : ""}`;
  };

  return (
    <AppShell>
      <AutoRefresh active={!!job} ms={5000} />
      <Stack spacing={3}>
        <Box>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <TextLink href="/politicians">‹ What politicians trade</TextLink>
          </Typography>
          <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
            <PersonAvatar
              name={person.memberName}
              party={person.party}
              photoId={person.photoId}
              size={88}
            />
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="h1">{person.memberName}</Typography>
              <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                <PartyBadge party={person.party} full />
                <Typography color="text.secondary">
                  {person.chamber === "house" ? "Representative" : "Senator"},{" "}
                  {CHAMBER_LABEL[person.chamber]} {placeLabel(person.chamber, person.state)}
                </Typography>
              </Stack>
              {person.photoId && photoCredit && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  component="div"
                  sx={{ mt: 0.5 }}
                >
                  Photo: {photoCredit}
                </Typography>
              )}
            </Box>
            {person.followed ? (
              <ActionButton
                variant="outlined"
                color="inherit"
                action={unfollowAction.bind(null, key)}
              >
                Following ✓
              </ActionButton>
            ) : (
              <ActionButton variant="contained" action={followAction.bind(null, key)}>
                Follow
              </ActionButton>
            )}
          </Stack>
        </Box>

        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
          }}
        >
          {[
            { label: "Reported trades", value: int(person.trades) },
            { label: "Bought · sold", value: `${int(person.buys)} · ${int(person.sells)}` },
            {
              label: "Typical reporting delay",
              value: person.medianLateDays == null ? "—" : `${person.medianLateDays} days`,
            },
            { label: "Latest report", value: day(person.lastDisclosed) },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent>
                <Typography variant="overline" color="text.secondary">
                  {s.label}
                </Typography>
                <Typography variant="h3">{s.value}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        <PageExplainer>
          these are the trades {person.memberName} reported, newest first. Following someone puts
          them at the top of the politicians page and keeps prices for their stocks downloaded, so
          the what-ifs below stay current. The test below asks one question: if you had copied each
          purchase as soon as the public could see it, would you have done better than just putting
          the same money in the S&amp;P 500 fund (SPY) on the same days?
        </PageExplainer>

        <Card>
          <CardContent>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1 }}>
              <Typography variant="h2" sx={{ flexGrow: 1 }}>
                If you had copied them: $1,000 per reported purchase
              </Typography>
              {Object.entries(SINCE).map(([k, v]) => (
                <ChipLink
                  key={k}
                  label={v.label}

                  href={q({ since: k === "1y" ? "" : k })}
                  color={k === sinceKey ? "primary" : "default"}
                />
              ))}
              <ChipLink
                label={includeFamily ? "Incl. spouse & children" : "Their own account only"}
                variant="outlined"

                href={q({ family: includeFamily ? "no" : "" })}
              />
            </Stack>
            {!test || !r || !t ? (
              <Alert severity="info">No SPY prices stored yet, so the test can&apos;t run.</Alert>
            ) : test.buys === 0 ? (
              <Alert severity="info">
                No stock or fund purchases with prices in this period.
                {test.missing.length > 0 &&
                  ` Prices are missing for ${test.missing.join(", ")}; follow them to download those.`}
              </Alert>
            ) : (
              <Stack spacing={2}>
                <Stack direction={{ xs: "column", md: "row" }} spacing={3}>
                  <Box>
                    <Typography variant="overline">Copying their reports</Typography>
                    <Typography variant="h3">{money(r.value, 0)}</Typography>
                    <Typography
                      variant="body2"
                      color={r.totalReturn >= 0 ? "success.main" : "error.main"}
                    >
                      {signedPct(r.totalReturn)} on {money(test.capital, 0)}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="overline">
                      <Term k="sameDaysBenchmark">Same days in SPY</Term>
                    </Typography>
                    <Typography variant="h3">{money(r.matchedValue, 0)}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {signedPct(r.matchedReturn)}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="overline">At their own trade dates</Typography>
                    <Typography variant="h3">{money(t.value, 0)}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {signedPct(t.totalReturn)} · not possible for you
                    </Typography>
                  </Box>
                </Stack>
                <Typography variant="body1">
                  {r.value >= r.matchedValue ? (
                    <>
                      Copying them came out <b>{money(r.value - r.matchedValue, 0)} ahead</b> of
                      putting the same money in SPY on the same days.
                    </>
                  ) : (
                    <>
                      Copying them came out <b>{money(r.matchedValue - r.value, 0)} behind</b>{" "}
                      putting the same money in SPY on the same days.
                    </>
                  )}{" "}
                  {t.value > r.value
                    ? `Waiting for the reports cost ${money(t.value - r.value, 0)} compared with their own timing, which nobody outside could have matched.`
                    : `Their own timing wouldn't have done better than copying after the reports.`}{" "}
                  This is {int(test.buys)} purchases over a short stretch: read it as a story about
                  the past, not a prediction.
                </Typography>
                <CopyChart points={points} />
                <Typography variant="caption" color="text.secondary">
                  Each reported purchase of a stock or fund gets $1,000 at the market open after the
                  report went public (with 0.05% slippage); each reported sale sells what was copied
                  from them (half for “sold some”). Options, bonds and private holdings are skipped.
                  Money starts at {money(test.capital, 0)}, enough for every purchase. Biggest drop
                  along the way: {pct(Math.abs(r.maxDrawdown))}.
                  {test.missing.length > 0 &&
                    ` No prices yet for ${test.missing.join(", ")}, so those were skipped.`}
                </Typography>
              </Stack>
            )}
            {test && test.missing.length > 0 && (
              <Box sx={{ mt: 1 }}>
                <ActionButton
                  size="small"
                  variant="outlined"
                  action={checkForReports.bind(null, [key])}
                  disabled={!!job}
                  doneLabel="Downloading…"
                >
                  Download prices for their stocks
                </ActionButton>
              </Box>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              Copy them with play money from now on
            </Typography>
            <CopyPotForm
              memberKey={key}
              memberName={person.memberName}
              defaultAmount={(await loadSettings()).testing.potAmount}
            />
          </CardContent>
        </Card>

        <Box>
          <Typography variant="h2" sx={{ mb: 1.5 }}>
            Their reported trades
          </Typography>
          <PoliticianExplorer
            mode="person"
            base={`/politicians/${key}`}
            filters={f}
            extra={copySettings}
            trades={trades}
          />
        </Box>

        {unreadable.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                Reports the lab couldn&apos;t read
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Paper reports are scanned pictures, so their trades aren&apos;t in the lists or
                tests above. Open them to read them yourself.
              </Typography>
              <Stack spacing={0.5}>
                {unreadable.map((f) => (
                  <Typography key={f._id} variant="body2">
                    {day(f.disclosedDate)} ·{" "}
                    <Link href={f.url} target="_blank" rel="noopener noreferrer">
                      {f.format === "paper" ? "Paper report" : "Report"}
                    </Link>
                    {f.status === "failed" &&
                      ` (couldn't download: ${f.error ?? "unknown error"}; tried again next evening)`}
                  </Typography>
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}
      </Stack>
    </AppShell>
  );
}
