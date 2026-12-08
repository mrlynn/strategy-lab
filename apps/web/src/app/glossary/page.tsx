import Stack from "@mui/material/Stack";
import { GLOSSARY_SECTIONS, type GlossaryEntry } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { GlossaryBrowser } from "@/components/glossary/GlossaryBrowser";

export default function GlossaryPage() {
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Glossary"
          subtitle="Every trading word the app uses, in plain English. The same text appears when you hover an underlined word anywhere else."
        />
        <GlossaryBrowser
          sections={GLOSSARY_SECTIONS.map((section) => ({
            title: section.title,
            entries: Object.entries(section.entries as Record<string, GlossaryEntry>).map(
              ([key, e]) => ({
                key,
                term: e.term,
                short: e.short,
                long: e.long,
                ...(e.goodBad ? { goodBad: e.goodBad } : {}),
              }),
            ),
          }))}
        />
      </Stack>
    </AppShell>
  );
}
