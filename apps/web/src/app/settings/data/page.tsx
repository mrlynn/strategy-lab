import Stack from "@mui/material/Stack";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { loadCoverage } from "@/lib/coverage";
import { keyStatus, loadSettings } from "@/lib/settings";
import { DataForm } from "./DataForm";

export const dynamic = "force-dynamic";

export default async function DataSettingsPage() {
  const [settings, coverage] = await Promise.all([loadSettings(), loadCoverage()]);
  const envStart = process.env.DATA_START?.match(/^\d{4}-\d{2}-\d{2}$/)
    ? process.env.DATA_START
    : "2016-01-01";
  return (
    <Stack spacing={3}>
      <SectionHeader id="data" />
      <DataForm
        initial={settings.data}
        envStartYear={Number(envStart.slice(0, 4))}
        thisYear={new Date().getFullYear()}
        keys={{ alpaca: keyStatus("alpaca").set, tiingo: keyStatus("tiingo").set }}
        coverage={{
          first: coverage.first,
          last: coverage.last,
          symbols: coverage.symbols.length,
        }}
      />
    </Stack>
  );
}
