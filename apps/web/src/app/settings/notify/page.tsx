import Stack from "@mui/material/Stack";
import { getNotifyState } from "@strategy-lab/db";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { getDb } from "@/lib/db";
import { loadSettings } from "@/lib/settings";
import { NotifyForm } from "./NotifyForm";

export const dynamic = "force-dynamic";

export default async function NotifySettingsPage() {
  const [settings, state] = await Promise.all([
    loadSettings(),
    getNotifyState(getDb()).catch(() => null),
  ]);
  return (
    <Stack spacing={3}>
      <SectionHeader id="notify" />
      <NotifyForm
        initial={settings.notify}
        isMac={process.platform === "darwin"}
        phoneOn={settings.phone.on}
        ntfyTokenSet={Boolean(process.env.NTFY_TOKEN?.trim())}
        lastSentAt={state?.lastSentAt?.toISOString() ?? null}
        lastError={
          state?.lastError
            ? { at: state.lastError.at.toISOString(), message: state.lastError.message }
            : null
        }
      />
    </Stack>
  );
}
