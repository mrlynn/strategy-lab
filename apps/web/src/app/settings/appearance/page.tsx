import Stack from "@mui/material/Stack";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { loadSettings } from "@/lib/settings";
import { AppearanceForm } from "./AppearanceForm";

export const dynamic = "force-dynamic";

export default async function AppearanceSettingsPage() {
  const settings = await loadSettings();
  return (
    <Stack spacing={3}>
      <SectionHeader id="appearance" />
      <AppearanceForm initial={settings.appearance} />
    </Stack>
  );
}
