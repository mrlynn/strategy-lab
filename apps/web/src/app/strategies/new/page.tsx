import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listStrategies } from "@strategy-lab/db";
import { LEARNING_EXAMPLES } from "@strategy-lab/engine";
import { AppShell } from "@/components/AppShell";
import { StrategyEditor } from "@/components/editor/StrategyEditor";
import { BLANK_SPEC } from "@/components/editor/spec-helpers";
import { loadCoverage } from "@/lib/coverage";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewStrategyPage({
  searchParams,
}: {
  searchParams: Promise<{ example?: string }>;
}) {
  const { example } = await searchParams;
  const ex = LEARNING_EXAMPLES.find((e) => e.id === example);
  const [coverage, existing] = await Promise.all([loadCoverage(), listStrategies(getDb())]);
  // Example names must be unique as strategy names; number the copy if needed.
  const taken = new Set(existing.map((s) => s.name));
  let name = ex?.name ?? "My strategy";
  for (let i = 2; taken.has(name); i++) name = `${ex?.name ?? "My strategy"} (${i})`;

  return (
    <AppShell>
      <Stack spacing={3}>
        <Typography variant="h1">{ex ? `Example: ${ex.name}` : "New strategy"}</Typography>
        {!ex && (
          <Typography color="text.secondary">
            This starts as a simple trend filter: own SPY while its price is above its 200-day
            average. Change any part of it.
          </Typography>
        )}
        <StrategyEditor
          name={name}
          description={ex?.tagline ?? ""}
          spec={ex?.spec ?? BLANK_SPEC}
          coverage={{ first: coverage.first, last: coverage.last }}
          {...(ex ? { intro: { idea: ex.idea, watchFor: ex.watchFor, terms: ex.terms } } : {})}
        />
      </Stack>
    </AppShell>
  );
}
