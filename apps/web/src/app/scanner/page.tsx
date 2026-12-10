import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { FREE_FEED_NOTE } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Scanner } from "@/components/live/Scanner";
import { TextLink } from "@/components/links";

export const dynamic = "force-dynamic";

export default function ScannerPage() {
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Scanner"
          subtitle="Which stocks are moving, jumping or unusually busy right now."
        />
        <PageExplainer>
          day traders start each morning by scanning hundreds of stocks for the few that are doing
          something: opening far from yesterday&apos;s close (a gap), moving a lot, breaking to new
          highs, or trading far more shares than usual. This page checks the S&amp;P 500 (or your
          own stocks) about every 30 seconds while the market is open. Click the chart icon to study
          one on the <TextLink href="/desk">Trading desk</TextLink>, or the bell to get a live
          alert. A stock on a list isn&apos;t a tip: it only means something is happening.
        </PageExplainer>
        <Scanner />
        <Typography variant="caption" color="text.secondary">
          {FREE_FEED_NOTE} Year highs and lows come from the stored daily prices, with splits taken
          out.
        </Typography>
      </Stack>
    </AppShell>
  );
}
