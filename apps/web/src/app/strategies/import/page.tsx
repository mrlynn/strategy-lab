import Stack from "@mui/material/Stack";
import { listStrategies } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { ImportStrategy } from "@/components/editor/ImportStrategy";
import { loadCoverage } from "@/lib/coverage";
import { getDb } from "@/lib/db";
import { loadMyStockOptions } from "@/lib/my-stocks";
import { loadSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Open a strategy someone shared: from a link (the code after `#` is read in
 * the browser only), a pasted share code, or a downloaded file. The rules are
 * checked, then open in the editor; nothing is saved until Save or Run.
 */
export default async function ImportStrategyPage() {
  const [coverage, existing, myStocks, settings] = await Promise.all([
    loadCoverage(),
    listStrategies(getDb()),
    loadMyStockOptions(),
    loadSettings(),
  ]);
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Strategies"
          title="Open a shared strategy"
          subtitle="Rules someone sent you, as a link, a share code or a file. They're checked first, and nothing is saved until you save or run them."
        />
        <ImportStrategy
          takenNames={existing.map((s) => s.name)}
          knownSymbols={coverage.symbols.map((s) => s.symbol)}
          testing={settings.testing}
          testPercent={settings.testing.testPercent}
          coverage={{ first: coverage.first, last: coverage.last }}
          myStocks={myStocks}
        />
      </Stack>
    </AppShell>
  );
}
