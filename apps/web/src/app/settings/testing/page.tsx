import Stack from "@mui/material/Stack";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { loadSettings } from "@/lib/settings";
import { TestingForm } from "./TestingForm";

export const dynamic = "force-dynamic";

export default async function TestingSettingsPage() {
  const settings = await loadSettings();
  return (
    <Stack spacing={3}>
      <SectionHeader id="testing" />
      <TestingForm initial={settings.testing} />
    </Stack>
  );
}
