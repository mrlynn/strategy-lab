import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { enqueueJob } from "@strategy-lab/db";
import { sectorStory } from "@strategy-lab/shared";
import { ActionButton } from "@/components/ActionButton";
import { AppShell } from "@/components/AppShell";
import { JumpBar } from "@/components/JumpBar";
import { PageHeader } from "@/components/PageHeader";
import { BriefingCard } from "@/components/assistant/BriefingCard";
import {
  CalendarCard,
  Headlines,
  LessonCard,
  MoversCard,
  MyMoneyCard,
  SignalsCard,
} from "@/components/market/HubCards";
import { PulseGrid } from "@/components/market/PulseGrid";
import { SectorHeatmap } from "@/components/market/SectorHeatmap";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { getDb } from "@/lib/db";
import { day } from "@/lib/format";
import { loadMarketHub } from "@/lib/market-hub";
import { loadSettings } from "@/lib/settings";
import { refreshMarketNow } from "./actions";

export const dynamic = "force-dynamic";

function greeting(): string {
  const h = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/New_York",
    }).format(new Date()),
  );
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/**
 * The market hub, the app's home page. In order: what the market did (pulse,
 * story, sectors), what it means for you (money, signals, movers), and what's
 * coming (calendar), with one idea to learn.
 */
export default async function MarketPage() {
  const [hub, settings] = await Promise.all([loadMarketHub(), loadSettings()]);

  // First visit: nothing downloaded yet, so fetch it now (once a day at most).
  if (!hub.status.at && !hub.status.busy)
    await enqueueJob(
      getDb(),
      "refresh-market",
      {},
      {
        dedupeKey: `refresh-market:first:${hub.today}`,
        maxAttempts: 1,
      },
    ).catch(() => {});

  const story = sectorStory(hub.sectors);
  const nextEcon = hub.calendar.find((c) => c.type === "econ" && c.date === hub.today);

  return (
    <AppShell>
      <AutoRefresh active={hub.status.busy} />
      <Stack spacing={3}>
        <PageHeader
          eyebrow={greeting()}
          title="Market hub"
          subtitle={
            <>
              What the market did{hub.asOf ? ` on ${day(hub.asOf)}` : ""}, what it means for you,
              and what&apos;s coming up.
              {nextEcon?.type === "econ" && (
                <>
                  {" "}
                  <b>
                    Today: {nextEcon.title} at {nextEcon.time} ET.
                  </b>
                </>
              )}
            </>
          }
          actions={
            <ActionButton
              variant="outlined"
              action={refreshMarketNow}
              pendingLabel="Queuing…"
              disabled={hub.status.busy}
            >
              {hub.status.busy ? "Updating…" : "Update now"}
            </ActionButton>
          }
        />
        <JumpBar />

        {hub.status.problems.length > 0 && (
          <Alert severity="info" variant="outlined">
            {hub.status.problems.length === 1 ? (
              <>One thing didn&apos;t update last time: {lowerFirst(hub.status.problems[0]!)}.</>
            ) : (
              <>
                A few things didn&apos;t update last time:
                <Box component="ul" sx={{ my: 0.5, pl: 2.5 }}>
                  {hub.status.problems.map((p) => (
                    <li key={p}>{p}.</li>
                  ))}
                </Box>
              </>
            )}{" "}
            Everything else on this page is current, and it tries again with the next update.
          </Alert>
        )}

        <Box>
          <Stack direction="row" sx={{ alignItems: "baseline", mb: 1.5 }} spacing={1}>
            <Typography variant="h2" sx={{ flexGrow: 1 }} data-jump-label="Pulse">
              Market pulse
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Hover a name for what it is. Last close, not live.
            </Typography>
          </Stack>
          <PulseGrid tiles={hub.tiles} />
        </Box>

        <Box
          sx={{
            display: "grid",
            gap: 3,
            gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
            alignItems: "stretch",
          }}
        >
          {settings.ai.briefing ? (
            <BriefingCard kind="market">
              <Headlines items={hub.headlines} />
            </BriefingCard>
          ) : (
            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  Today&apos;s story
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  The local AI briefing is switched off in Settings › Ask AI. Here are the
                  market&apos;s headlines.
                </Typography>
                <Headlines items={hub.headlines} />
              </CardContent>
            </Card>
          )}
          <LessonCard lesson={hub.lesson} />
        </Box>

        <Box
          sx={{
            display: "grid",
            gap: 3,
            gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
          }}
        >
          <SectorHeatmap sectors={hub.sectors} story={story} />
          <CalendarCard
            items={hub.calendar}
            today={hub.today}
            econRunsOut={hub.econRunsOut}
            earningsSource={hub.earningsSource}
          />
        </Box>

        <Box
          sx={{
            display: "grid",
            gap: 3,
            gridTemplateColumns: { xs: "1fr", lg: "repeat(2, minmax(0, 1fr))" },
          }}
        >
          <MyMoneyCard money={hub.money} asOf={hub.asOf} />
          <SignalsCard s={hub.signals} />
        </Box>

        <MoversCard movers={hub.movers} congress={hub.congress} />

        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "75ch" }}>
          Prices are daily closes, not live quotes. Index levels, yields, the fear gauge, oil and
          the dollar come from the St. Louis Fed&apos;s free FRED site the morning after; until
          then, and for gold and small companies, a fund that tracks the same thing stands in. This
          page is for understanding the market, not advice.
          {hub.status.at &&
            ` Last updated ${new Date(hub.status.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET.`}
        </Typography>
      </Stack>
    </AppShell>
  );
}

function lowerFirst(s: string) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
