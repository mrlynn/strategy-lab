import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { AppShell } from "@/components/AppShell";

const MILESTONES = [
  {
    name: "Data and engine",
    detail: "Ingest, adjusted prices, JSON rules, next-bar fills, metrics",
  },
  { name: "UI", detail: "Strategy editor, run history, charts, in-sample vs out-of-sample" },
  { name: "Paper trading and alerts", detail: "Daily paper runs, simulated portfolio, signals" },
  { name: "Journal", detail: "Broker CSV import, plan vs actual, trade notes" },
];

export default function DashboardPage() {
  return (
    <AppShell>
      <Stack spacing={3}>
        <Typography variant="h1">Dashboard</Typography>
        <Typography color="text.secondary">
          No strategies yet. The engine arrives in Milestone 1; until then, the System page shows
          the database and worker are wired up.
        </Typography>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
          {MILESTONES.map((m, i) => (
            <Card key={m.name} sx={{ flex: 1 }}>
              <CardContent>
                <Chip label={`Milestone ${i + 1}`} size="small" sx={{ mb: 1 }} />
                <Typography variant="h2" gutterBottom>
                  {m.name}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {m.detail}
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Stack>
      </Stack>
    </AppShell>
  );
}
