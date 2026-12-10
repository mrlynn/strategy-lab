import Stack from "@mui/material/Stack";
import { AppShell } from "@/components/AppShell";
import { JumpBar } from "@/components/JumpBar";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Term } from "@/components/Term";
import { TextLink } from "@/components/links";
import { OvernightBoard } from "@/components/overnight/OvernightBoard";

export const dynamic = "force-dynamic";

/**
 * What happened while the US market was shut, for a look before the 9:30 bell:
 * the night in a nutshell, US funds before the bell, your stocks' gaps,
 * movers with headlines, earnings, and markets abroad plus Bitcoin.
 */
export default function OvernightPage() {
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          eyebrow="Before the bell"
          title="Overnight"
          subtitle="What happened between yesterday's 4 PM close and the 9:30 AM opening bell."
        />
        <PageExplainer>
          the stock market&apos;s official hours are 9:30 AM to 4 PM New York time, but a lot
          happens outside them. Stocks keep trading in thin{" "}
          <Term k="extendedHours">after-hours and pre-market</Term> sessions, companies release
          earnings, and markets in Asia and Europe trade while New York sleeps. All of that decides
          whether a stock opens with a <Term k="gap">gap</Term> above or below where it closed. Look
          here before the open, then use the <TextLink href="/scanner">Scanner</TextLink> once
          trading starts. The page refreshes itself every minute.
        </PageExplainer>
        <JumpBar />
        <OvernightBoard />
      </Stack>
    </AppShell>
  );
}
