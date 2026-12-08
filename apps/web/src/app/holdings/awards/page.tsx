import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { sharesText } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { AwardCard } from "@/components/holdings/AwardCard";
import { GrantForm } from "@/components/holdings/AwardForms";
import { LinkButton } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { money } from "@/lib/format";
import { loadAwards } from "@/lib/rsu";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function AwardsPage() {
  const { grants, totals, today } = await loadAwards();
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Stock awards"
          subtitle={
            <>
              Shares your employer has promised you (<Term k="rsu">RSUs</Term>) and when each batch
              becomes yours.
            </>
          }
          actions={
            <LinkButton variant="outlined" href="/holdings">
              Back to What I own
            </LinkButton>
          }
        />

        <PageExplainer>
          shares your employer has promised you (<Term k="rsu">RSUs</Term>) and when each batch
          becomes yours. Until its vest date a batch isn&apos;t owned, so it&apos;s kept out of your
          What I own totals. Once shares vest they show up in your E*TRADE stock plan account, and
          importing that brings them into What I own.
        </PageExplainer>

        {grants.length > 1 && (
          <Typography>
            All awards together: <b>{sharesText(totals.unvested)} shares</b> still to vest
            {totals.unvestedValue != null
              ? `, about ${money(totals.unvestedValue, 0)} at today's prices`
              : ""}
            .
          </Typography>
        )}

        {grants.map((v) => (
          <AwardCard key={v.grant.id} view={v} today={today} />
        ))}

        <Card>
          <CardContent>
            <Typography variant="h2" gutterBottom>
              {grants.length ? "Add another award" : "Add a stock award"}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Type the ticker and grant date, then paste the vesting schedule: one line per vest
              date with its number of shares. The lab shows what it read before you save.
            </Typography>
            <GrantForm />
          </CardContent>
        </Card>

        <Alert severity="info" variant="outlined">
          <Typography variant="body2">
            <b>About the dollar amounts:</b> they are today&apos;s price times the shares, before
            tax. When shares <Term k="vesting">vest</Term> they count as pay, and tax is usually
            taken by holding back some shares, so fewer will arrive. The price on each vest day
            becomes those shares&apos; <Term k="costBasis">price paid</Term>.
          </Typography>
        </Alert>
      </Stack>
    </AppShell>
  );
}
