import Stack from "@mui/material/Stack";
import { phoneAddresses } from "@strategy-lab/db";
import { headers } from "next/headers";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { appPort, gatewayStatus } from "@/lib/phone/gateway";
import { viaPhone } from "@/lib/phone/session";
import { loadSettings } from "@/lib/settings";
import { PhoneForm } from "./PhoneForm";

export const dynamic = "force-dynamic";

export default async function PhoneSettingsPage() {
  const settings = await loadSettings();
  const onPhone = viaPhone(await headers());
  const addresses = phoneAddresses(settings.phone.port);
  return (
    <Stack spacing={3}>
      <SectionHeader id="phone" />
      <PhoneForm
        initial={settings.phone}
        status={gatewayStatus()}
        appPort={appPort()}
        addresses={addresses}
        onPhone={onPhone}
      />
    </Stack>
  );
}
