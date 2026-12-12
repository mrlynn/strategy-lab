import Stack from "@mui/material/Stack";
import { listStrategies, readyMyStockSymbols } from "@strategy-lab/db";
import { AGGRESSIVE_EXAMPLES } from "@strategy-lab/engine";
import { AppShell } from "@/components/AppShell";
import { NewPotForm } from "@/components/pots/NewPotForm";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { latestRunsByStrategy, recordLine } from "@/lib/records";
import { PageHeader } from "@/components/PageHeader";
import { loadSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function NewPotPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string }>;
}) {
  const asked = Number((await searchParams).amount);
  const db = getDb();
  const [strategies, mine, settings] = await Promise.all([
    listStrategies(db),
    readyMyStockSymbols(db),
    loadSettings(),
  ]);
  const runs = await latestRunsByStrategy(strategies.map((s) => s._id));
  const byName = new Map(strategies.map((s) => [s.name, s]));
  const exampleNames = new Set(
    AGGRESSIVE_EXAMPLES.flatMap((e) => [e.name, `${e.name} (with my stocks)`]),
  );

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Play money"
          title="Start a play-money pot"
          subtitle={
            <>
              A <Term k="playMoneyPot">play-money pot</Term> is{" "}
              <Term k="paperTrading">paper trading</Term>: a pretend amount that follows the
              strategies you pick, using only prices from after today. Each evening the rules
              decide, and their orders fill at the next open with costs, just like a backtest. Your
              real long-term holdings aren&apos;t touched, and nothing is ever bought or sold for
              real.
            </>
          }
        />
        <NewPotForm
          defaultAmount={asked > 0 && asked < 1e9 ? Math.round(asked) : settings.testing.potAmount}
          examples={AGGRESSIVE_EXAMPLES.map((e) => {
            const s = byName.get(e.name);
            const record = s ? recordLine(runs.get(s._id.toHexString())) : undefined;
            return {
              id: e.id,
              name: e.name,
              tagline: e.tagline,
              idea: e.idea,
              risks: e.risks,
              pace: e.pace,
              ...(record ? { record } : {}),
            };
          })}
          strategies={strategies
            .filter((s) => !exampleNames.has(s.name))
            .map((s) => {
              const record = recordLine(runs.get(s._id.toHexString()));
              return { id: s._id.toHexString(), name: s.name, ...(record ? { record } : {}) };
            })}
          myStocks={mine}
        />
      </Stack>
    </AppShell>
  );
}
