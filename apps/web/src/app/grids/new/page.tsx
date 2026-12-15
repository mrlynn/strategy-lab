import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import { getStrategy, isObjectId, listStrategyVersions } from "@strategy-lab/db";
import { findKnobs } from "@strategy-lab/engine";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { GridSetup } from "@/components/grid/GridSetup";
import { LinkButton, TextLink } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Term } from "@/components/Term";
import { loadCoverage } from "@/lib/coverage";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewGridPage({
  searchParams,
}: {
  searchParams: Promise<{ strategy?: string }>;
}) {
  const { strategy: id } = await searchParams;
  if (!id || !isObjectId(id)) notFound();
  const db = getDb();
  const [strategy, versions, coverage] = await Promise.all([
    getStrategy(db, id),
    listStrategyVersions(db, id),
    loadCoverage(),
  ]);
  if (!strategy) notFound();
  const latest = versions[0];
  const knobs = latest ? findKnobs(latest.spec) : [];
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Settings grid"
          title={`Try many settings: ${strategy.name}`}
          subtitle="Runs these rules once for every combination of a couple of their numbers, shows the results as a heatmap, then replays history year by year the way you'd really have had to pick."
          actions={
            <LinkButton variant="outlined" href={`/strategies/${id}`}>
              Back to the rules
            </LinkButton>
          }
        />
        <PageExplainer>
          Trying lots of settings and keeping the best one is the most common way people fool
          themselves (<Term k="overfitting">overfitting</Term>). This page does the trying for you,
          but grades it honestly: the <Term k="heatmap">heatmap</Term> shows the practice years and
          the kept-back test years side by side, and the <Term k="walkForward">walk-forward</Term>{" "}
          test only ever picks from the past. If the best square only shines in practice,
          you&apos;ll see it.
        </PageExplainer>
        <Card>
          <CardContent>
            {!latest ? (
              <Alert severity="info">
                Save this strategy once first, then come back.{" "}
                <TextLink href={`/strategies/${id}`}>Open the rules</TextLink>
              </Alert>
            ) : !knobs.length ? (
              <Alert severity="info">
                These rules have no numbers to move (for example only a MACD cross with its standard
                settings). Add a number, such as a moving-average length or a stop-loss percent, and
                try again.
              </Alert>
            ) : (
              <GridSetup
                strategyId={id}
                knobs={knobs}
                coverage={{ first: coverage.first, last: coverage.last }}
              />
            )}
          </CardContent>
        </Card>
      </Stack>
    </AppShell>
  );
}
