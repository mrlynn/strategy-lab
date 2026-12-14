import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import { EmptyState } from "@/components/EmptyState";
import { MilestoneBadge, MilestoneGlow } from "@/components/brand/Milestone";
import { potMilestone } from "@/lib/delight";
import { Sparkline } from "@/components/Sparkline";
import { Stat } from "@/components/Stat";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listPots } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { CardLink, LinkButton } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, money, signedPct } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function PotsPage() {
  const pots = await listPots(getDb());
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Play money"
          subtitle={
            <>
              Try a more aggressive approach with pretend money first. Each{" "}
              <Term k="playMoneyPot">pot</Term> trades forward one day at a time on new prices and
              is compared with the same money simply held in SPY.
            </>
          }
          actions={
            <LinkButton variant="contained" href="/pots/new">
              New pot
            </LinkButton>
          }
        />

        <PageExplainer>
          each pot is pretend money traded by a rule, side by side with the same money simply left
          in SPY. If a pot stays ahead of SPY over a few months, that style might be worth a closer
          look. If not, you found out for free.
        </PageExplainer>

        {pots.length === 0 && (
          <EmptyState
            title="No play-money pots yet"
            action={
              <LinkButton variant="contained" href="/pots/new">
                Start a pot
              </LinkButton>
            }
          >
            Start one with the amount you&apos;re thinking of setting aside, and check back over the
            next few weeks. Nothing real is ever bought or sold.
          </EmptyState>
        )}

        <Grid container spacing={2}>
          {pots.map((p) => {
            const s = p.latest;
            const ahead = s ? s.value - s.benchmarkValue : 0;
            const started = s != null && s.curve.length > 1;
            const milestone =
              s && p.status !== "stopped"
                ? potMilestone({
                    totalReturn: s.totalReturn,
                    benchmarkReturn: s.benchmarkReturn,
                    days: s.curve.length,
                  })
                : null;
            return (
              <Grid key={p._id.toHexString()} size={{ xs: 12, md: 6, xl: 4 }}>
                <MilestoneGlow
                  milestone={milestone}
                  celebrateId={milestone ? `pot:${p._id.toHexString()}:${milestone.id}` : undefined}
                  sx={{ height: "100%" }}
                >
                  <Card sx={{ height: "100%" }}>
                    <CardLink href={`/pots/${p._id.toHexString()}`} sx={{ height: "100%" }}>
                      <CardContent>
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                          <Typography variant="h3" component="h2" sx={{ flexGrow: 1 }}>
                            {p.name}
                          </Typography>
                          {p.status === "stopped" && <Chip size="small" label="Stopped" />}
                          {milestone && <MilestoneBadge milestone={milestone} />}
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                          {money(p.amount, 0)} since {day(p.startDate)} ·{" "}
                          {p.sleeves.map((x) => x.name).join(", ")}
                        </Typography>
                        <Stack
                          direction="row"
                          sx={{
                            mt: 2,
                            gap: 2,
                            alignItems: "flex-end",
                            justifyContent: "space-between",
                          }}
                        >
                          {s ? (
                            <Stat
                              label="Worth now"
                              change={s.totalReturn}
                              value={
                                <>
                                  {money(s.value, 0)}{" "}
                                  <Box
                                    component="span"
                                    sx={{
                                      fontSize: "0.9375rem",
                                      color: s.totalReturn >= 0 ? "success.main" : "error.main",
                                    }}
                                  >
                                    {signedPct(s.totalReturn)}
                                  </Box>
                                </>
                              }
                              sub={
                                started
                                  ? ahead >= 0
                                    ? `Ahead of SPY by ${money(ahead, 0)}`
                                    : `Behind SPY by ${money(-ahead, 0)}`
                                  : "Just started: the first trades come after the next close"
                              }
                            />
                          ) : (
                            <Typography color="text.secondary">
                              Waiting for its first update.
                            </Typography>
                          )}
                          {s && started && (
                            <Sparkline
                              label={`${p.name} against the same money in SPY`}
                              series={[
                                {
                                  values: s.curve.map((c) => c.benchmark),
                                  color: "var(--mui-palette-text-disabled)",
                                  dashed: true,
                                },
                                {
                                  values: s.curve.map((c) => c.equity),
                                  color: "var(--mui-palette-primary-main)",
                                },
                              ]}
                            />
                          )}
                        </Stack>
                      </CardContent>
                    </CardLink>
                  </Card>
                </MilestoneGlow>
              </Grid>
            );
          })}
        </Grid>
      </Stack>
    </AppShell>
  );
}
