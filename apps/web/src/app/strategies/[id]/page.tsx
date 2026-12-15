import Stack from "@mui/material/Stack";
import { getStrategy, isObjectId, listStrategyVersions } from "@strategy-lab/db";
import { canonicalJson } from "@strategy-lab/engine";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { StrategyEditor } from "@/components/editor/StrategyEditor";
import { BLANK_SPEC } from "@/components/editor/spec-helpers";
import { loadCoverage } from "@/lib/coverage";
import { loadMyStockOptions } from "@/lib/my-stocks";
import { getDb } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { LinkButton } from "@/components/links";
import { loadSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function StrategyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  const db = getDb();
  const [strategy, versions, coverage, myStocks, settings] = await Promise.all([
    getStrategy(db, id),
    listStrategyVersions(db, id),
    loadCoverage(),
    loadMyStockOptions(),
    loadSettings(),
  ]);
  if (!strategy) notFound();
  const latest = versions[0];
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Strategy"
          title={strategy.name}
          actions={
            latest ? (
              <LinkButton variant="outlined" href={`/grids/new?strategy=${id}`}>
                Try many settings
              </LinkButton>
            ) : undefined
          }
        />
        <StrategyEditor
          strategyId={id}
          name={strategy.name}
          description={strategy.description ?? ""}
          spec={latest?.spec ?? BLANK_SPEC}
          {...(latest
            ? { savedCanonical: canonicalJson(latest.spec), latestVersion: latest.version }
            : {})}
          coverage={{ first: coverage.first, last: coverage.last }}
          myStocks={myStocks}
          testPercent={settings.testing.testPercent}
        />
      </Stack>
    </AppShell>
  );
}
