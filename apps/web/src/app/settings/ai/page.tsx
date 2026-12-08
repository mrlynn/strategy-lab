import Stack from "@mui/material/Stack";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { aiStatus } from "@/lib/ai/ollama";
import { AiForm } from "./AiForm";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const status = await aiStatus();
  return (
    <Stack spacing={3}>
      <SectionHeader id="ai" />
      <AiForm
        initial={status.settings}
        installed={status.installed}
        automatic={status.automatic}
        reachable={!status.problem?.startsWith("Couldn't reach")}
        problem={status.problem ?? null}
        host={status.host}
        envModel={process.env.AI_MODEL?.trim() || null}
      />
    </Stack>
  );
}
