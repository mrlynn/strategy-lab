import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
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

export const dynamic = "force-dynamic";

export default async function PotsPage() {
  const pots = await listPots(getDb());
  return (
    <AppShell>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          sx={{ alignItems: { sm: "flex-end" } }}
        >
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h1">Play money</Typography>
            <Typography color="text.secondary">
              Try a more aggressive approach with pretend money first. Each{" "}
              <Term k="playMoneyPot">pot</Term> trades forward one day at a time on new prices and
              is compared with the same money simply held in SPY.
            </Typography>
          </Box>
          <LinkButton variant="contained" href="/pots/new">
            New pot
          </LinkButton>
        </Stack>

        <PageExplainer>
          each pot is pretend money traded by a rule, side by side with the same money simply left
          in SPY. If a pot stays ahead of SPY over a few months, that style might be worth a closer
          look. If not, you found out for free.
        </PageExplainer>

        {pots.length === 0 && (
          <Alert severity="info">
            No pots yet. Start one with the amount you&apos;re thinking of setting aside, and check
            back over the next few weeks.
          </Alert>
        )}

        {pots.map((p) => {
          const s = p.latest;
          const ahead = s ? s.value - s.benchmarkValue : 0;
          return (
            <Card key={p._id.toHexString()}>
              <CardLink href={`/pots/${p._id.toHexString()}`}>
                <CardContent>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                    <Typography variant="h2" sx={{ flexGrow: 1 }}>
                      {p.name}
                    </Typography>
                    {p.status === "stopped" && <Chip size="small" label="Stopped" />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {money(p.amount, 0)} pretend money since {day(p.startDate)} ·{" "}
                    {p.sleeves.map((x) => x.name).join(", ")}
                  </Typography>
                  {s ? (
                    <Typography sx={{ mt: 1 }}>
                      Now <b>{money(s.value, 0)}</b> ({signedPct(s.totalReturn)}). The same money in
                      SPY: {money(s.benchmarkValue, 0)} ({signedPct(s.benchmarkReturn)}).{" "}
                      {s.curve.length > 1 &&
                        (ahead >= 0
                          ? `Ahead of SPY by ${money(ahead, 0)}.`
                          : `Behind SPY by ${money(-ahead, 0)}.`)}
                    </Typography>
                  ) : (
                    <Typography sx={{ mt: 1 }} color="text.secondary">
                      Waiting for its first update.
                    </Typography>
                  )}
                </CardContent>
              </CardLink>
            </Card>
          );
        })}
      </Stack>
    </AppShell>
  );
}
