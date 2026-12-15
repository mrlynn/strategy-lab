import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listStrategies } from "@strategy-lab/db";
import { LEARNING_EXAMPLES } from "@strategy-lab/engine";
import { EmptyState } from "@/components/EmptyState";
import { AppShell } from "@/components/AppShell";
import { CardLink, LinkButton } from "@/components/links";
import { getDb } from "@/lib/db";
import { day } from "@/lib/format";
import { toStrategyItem } from "@/lib/views";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function StrategiesPage() {
  const strategies = (await listStrategies(getDb())).map(toStrategyItem);
  return (
    <AppShell>
      <Stack spacing={4}>
        <PageHeader
          title="Strategies"
          subtitle="Sets of buy and sell rules. Start from an example or write your own, then test it on past prices."
          actions={
            <Stack direction="row" spacing={1}>
              <LinkButton variant="outlined" href="/strategies/import">
                Open a shared one
              </LinkButton>
              <LinkButton variant="contained" href="/strategies/new">
                New strategy
              </LinkButton>
            </Stack>
          }
        />

        <Stack spacing={2}>
          <Typography variant="h2">Your strategies</Typography>
          {strategies.length === 0 && (
            <EmptyState compact title="None of your own yet">
              The easiest start is one of the examples below: open it, read the idea, press “Save
              and run backtest”.
            </EmptyState>
          )}
          <Grid container spacing={2}>
            {strategies.map((s) => (
              <Grid key={s.id} size={{ xs: 12, sm: 6, md: 4, xl: 3 }}>
                <Card sx={{ height: "100%" }}>
                  <CardLink href={`/strategies/${s.id}`} sx={{ height: "100%" }}>
                    <CardContent>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                        {s.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Version {s.latestVersion} · updated {day(s.updatedAt)}
                      </Typography>
                      {s.description && (
                        <Typography variant="body2" sx={{ mt: 1 }}>
                          {s.description}
                        </Typography>
                      )}
                    </CardContent>
                  </CardLink>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Stack>

        <Stack spacing={2}>
          <Typography variant="h2">Learn from an example</Typography>
          <Typography variant="body2" color="text.secondary">
            Ready-made strategies, simplest first. Each explains its idea and what to look for in
            the results. Opening one makes your own copy; nothing is saved until you run or save it.
          </Typography>
          <Grid container spacing={2}>
            {LEARNING_EXAMPLES.map((ex, i) => (
              <Grid key={ex.id} size={{ xs: 12, sm: 6, md: 4, xl: 3 }}>
                <Card sx={{ height: "100%" }}>
                  <CardLink href={`/strategies/new?example=${ex.id}`} sx={{ height: "100%" }}>
                    <CardContent>
                      <Typography variant="overline" color="text.secondary">
                        Example {i + 1}
                      </Typography>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                        {ex.name}
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 1 }}>
                        {ex.tagline}
                      </Typography>
                    </CardContent>
                  </CardLink>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Stack>
      </Stack>
    </AppShell>
  );
}
