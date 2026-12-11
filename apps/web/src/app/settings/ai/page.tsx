import Stack from "@mui/material/Stack";
import { getAiUsage } from "@strategy-lab/db";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { cloudKeyPresent } from "@/lib/ai/claude";
import { aiStatus, pickQuickModel, suggestedModel } from "@/lib/ai/ollama";
import { getDb } from "@/lib/db";
import { AiForm } from "./AiForm";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const [status, usage] = await Promise.all([aiStatus(), getAiUsage(getDb())]);
  return (
    <Stack spacing={3}>
      <SectionHeader id="ai" />
      <AiForm
        initial={status.settings}
        installed={status.installed}
        sizes={status.sizes}
        memoryGb={status.memoryGb}
        suggestion={suggestedModel(status.memoryGb)}
        automatic={status.automatic}
        quickAutomatic={pickQuickModel(
          status.settings.model ?? status.automatic,
          status.installed,
          status.sizes,
          null,
        )}
        reachable={!status.problem?.startsWith("Couldn't reach")}
        problem={status.problem ?? null}
        host={status.host}
        envModel={process.env.AI_MODEL?.trim() || null}
        keyPresent={cloudKeyPresent()}
        usage={usage}
      />
    </Stack>
  );
}
