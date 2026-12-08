import Stack from "@mui/material/Stack";
import { politicianDataStatus } from "@strategy-lab/db";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { getDb } from "@/lib/db";
import { loadSettings } from "@/lib/settings";
import { PoliticiansForm } from "./PoliticiansForm";

export const dynamic = "force-dynamic";

export default async function PoliticianSettingsPage() {
  const [settings, status] = await Promise.all([loadSettings(), politicianDataStatus(getDb())]);
  return (
    <Stack spacing={3}>
      <SectionHeader id="politicians" />
      <PoliticiansForm
        initial={settings.politicians}
        thisYear={new Date().getFullYear()}
        status={{
          lastRunAt: status.lastRunAt?.toISOString() ?? null,
          trades: status.trades,
          filings: status.filings,
        }}
      />
    </Stack>
  );
}
