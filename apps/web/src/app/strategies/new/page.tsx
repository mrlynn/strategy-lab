import Stack from "@mui/material/Stack";
import { listStrategies } from "@strategy-lab/db";
import { LEARNING_EXAMPLES, STOCK_RULES } from "@strategy-lab/engine";
import { AppShell } from "@/components/AppShell";
import { StrategyEditor } from "@/components/editor/StrategyEditor";
import { BLANK_SPEC } from "@/components/editor/spec-helpers";
import { loadCoverage } from "@/lib/coverage";
import { getDb } from "@/lib/db";
import { loadMyStockOptions } from "@/lib/my-stocks";
import { PageHeader } from "@/components/PageHeader";
import { loadSettings } from "@/lib/settings";
import { withTestingDefaults } from "@strategy-lab/shared";

export const dynamic = "force-dynamic";

export default async function NewStrategyPage({
  searchParams,
}: {
  searchParams: Promise<{ example?: string; rule?: string; symbol?: string }>;
}) {
  const { example, rule, symbol } = await searchParams;
  // ?rule=trailing-stop&symbol=AAPL comes from a stock's page: one of the single-stock rules.
  const stockRule = STOCK_RULES.find((r) => r.id === rule);
  const ticker = symbol && /^[A-Za-z.]{1,8}$/.test(symbol) ? symbol.toUpperCase() : undefined;
  const fromStock =
    stockRule && ticker
      ? {
          ...stockRule,
          name: `${stockRule.name} on ${ticker}`,
          spec: stockRule.spec(ticker),
        }
      : undefined;
  const ex = fromStock ?? LEARNING_EXAMPLES.find((e) => e.id === example);
  const [coverage, existing, myStocks, settings] = await Promise.all([
    loadCoverage(),
    listStrategies(getDb()),
    loadMyStockOptions(),
    loadSettings(),
  ]);
  // Example names must be unique as strategy names; number the copy if needed.
  const taken = new Set(existing.map((s) => s.name));
  let name = ex?.name ?? "My strategy";
  for (let i = 2; taken.has(name); i++) name = `${ex?.name ?? "My strategy"} (${i})`;

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow={ex ? "Example strategy" : undefined}
          title={ex ? ex.name : "New strategy"}
          subtitle={
            ex
              ? undefined
              : "This starts as a simple trend filter: own SPY while its price is above its 200-day average. Change any part of it."
          }
        />
        <StrategyEditor
          name={name}
          description={ex?.tagline ?? ""}
          // Starting money, costs and benchmark from Settings > Testing defaults.
          spec={withTestingDefaults(ex?.spec ?? BLANK_SPEC, settings.testing)}
          testPercent={settings.testing.testPercent}
          coverage={{ first: coverage.first, last: coverage.last }}
          myStocks={myStocks}
          {...(ex ? { intro: { idea: ex.idea, watchFor: ex.watchFor, terms: ex.terms } } : {})}
        />
      </Stack>
    </AppShell>
  );
}
