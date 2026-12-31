import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { AppShell } from "@/components/AppShell";
import { RetirementAccountCard } from "@/components/holdings/RetirementAccountCard";
import { RetirementHistoryChart } from "@/components/holdings/RetirementBits";
import { RetirementImport } from "@/components/holdings/RetirementImport";
import { LinkButton } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Stat } from "@/components/Stat";
import { Term } from "@/components/Term";
import { day, money } from "@/lib/format";
import { loadRetirement } from "@/lib/retirement";

export const dynamic = "force-dynamic";

export default async function RetirementPage() {
  const rt = await loadRetirement();
  const accounts = rt.accounts.map((v) => v.account);
  const contributed = rt.accounts.reduce((s, v) => s + (v.latest?.contributionsTotal ?? 0), 0);
  const allHaveContrib = rt.accounts.every((v) => v.latest?.contributionsTotal != null);
  const newest = rt.accounts
    .map((v) => v.valueDate)
    .filter(Boolean)
    .sort()
    .at(-1);

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="What I own"
          title="Retirement accounts"
          subtitle="Your IRAs, 401(k)s and annuities: what each is worth, how it has grown since you put money in, and how it's invested, in plain words."
          actions={
            <LinkButton variant="outlined" href="/holdings">
              Back to What I own
            </LinkButton>
          }
        />

        <PageExplainer>
          <Term k="retirementAccount">retirement accounts</Term> don&apos;t change price every
          second like a stock you look up. The company sends a statement, usually every three
          months, and that&apos;s when the lab learns the new value. Drop each statement PDF here
          and the lab keeps a history. Funds with a ticker inside an account are updated every day
          from market prices; for annuities, the lab explains how each part works and roughly how
          it&apos;s doing between statements.
        </PageExplainer>

        {rt.accounts.length > 0 && (
          <Card>
            <CardContent>
              <Typography variant="h2" gutterBottom>
                All your retirement accounts together
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat label="Worth" sub={newest ? `Latest values, to ${day(newest)}` : undefined}>
                    {money(rt.total, 0)}
                  </Stat>
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat label="Accounts">{rt.accounts.length}</Stat>
                </Grid>
                {allHaveContrib && contributed > 0 && (
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat label="You've put in" sub="According to the statements">
                      {money(contributed, 0)}
                    </Stat>
                  </Grid>
                )}
              </Grid>
              {rt.accounts.length > 1 && (
                <Stack sx={{ mt: 2 }}>
                  <RetirementHistoryChart
                    points={rt.history.map((h) => ({
                      date: h.date,
                      values: { ...h.byAccount, total: h.total },
                    }))}
                    series={[
                      { id: "total", label: "All together" },
                      ...rt.accounts.map((v) => ({ id: v.account.id, label: v.account.name })),
                    ]}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Each point uses every account&apos;s latest statement on or before that date.
                  </Typography>
                </Stack>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              {rt.accounts.length ? "Add a statement" : "Add your first retirement account"}
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              Download the statement as a PDF from the company&apos;s website (look for “Statements”
              or “Documents”), then choose it here. The lab reads it on this computer, shows you
              what it found, and saves only after you check it. You can also type the numbers in.
            </Typography>
            <RetirementImport accounts={accounts} />
          </CardContent>
        </Card>

        <Stack spacing={3} id="accounts">
          {rt.accounts.map((v) => (
            <RetirementAccountCard key={v.account.id} view={v} />
          ))}
        </Stack>

        <Alert severity="info" variant="outlined">
          <Typography variant="subtitle2">Where your information goes</Typography>
          <Typography variant="body2">
            Nowhere outside your computer. The PDF is read in memory and thrown away; only the
            numbers you check are saved, in your own local database. Your name and address are never
            saved, and account numbers are cut to their last four digits. When the lab needs AI to
            read a statement, it uses the local model on this computer (Ollama), never a cloud
            model, even if you&apos;ve switched one on for Ask AI.
          </Typography>
        </Alert>
      </Stack>
    </AppShell>
  );
}
