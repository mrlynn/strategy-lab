import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { loadOnboarding } from "@strategy-lab/db";
import { cookies } from "next/headers";
import { LinkButton } from "@/components/links";
import { RunAction } from "@/components/settings/RunAction";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { getDb } from "@/lib/db";
import { SOURCE_URL, SUPPORT_URL } from "@/lib/support";
import { HIDDEN_NOTES_COOKIE, parseHiddenNotes } from "@/lib/page-notes";
import { restartStartHere, showAllPageNotes } from "../actions";

export const dynamic = "force-dynamic";

export default async function HelpSettingsPage() {
  const [{ progress }, jar] = await Promise.all([loadOnboarding(getDb()), cookies()]);
  const folded = parseHiddenNotes(jar.get(HIDDEN_NOTES_COOKIE)?.value).length;
  return (
    <Stack spacing={3}>
      <SectionHeader id="help" />
      <SettingsGroup>
        <SettingRow
          label='The "Start here" checklist'
          description={
            progress.finished
              ? "You've finished it, so it moved to the bottom of the sidebar. Starting over brings it back to the top and asks again about any step you skipped."
              : `${progress.doneCount} of ${progress.total} steps done. Starting over asks again about any step you skipped or marked as read.`
          }
          control={
            <Stack direction="row" spacing={1}>
              <LinkButton href="/start" size="small">
                Open
              </LinkButton>
              <RunAction
                label="Start over"
                action={restartStartHere}
                confirm={{
                  title: "Start the checklist over?",
                  body: "Skipped steps and the daily-routine step come back. Nothing you made (stocks, pots, rules you follow) is deleted, so those steps stay ticked.",
                  yes: "Start over",
                }}
              />
            </Stack>
          }
        />
        <SettingRow
          label='Folded "What this page means" notes'
          description={
            folded
              ? `You've folded the note away on ${folded} kind${folded === 1 ? "" : "s"} of page. Show them all again here.`
              : "None folded away right now. To hide all of them at once, use Appearance."
          }
          control={<RunAction label="Show all again" action={showAllPageNotes} />}
        />
      </SettingsGroup>

      <SettingsGroup title="Learning">
        <SettingRow
          label="Glossary"
          description="Every trading term the app uses, explained in plain English."
          control={
            <LinkButton href="/glossary" size="small">
              Open glossary
            </LinkButton>
          }
        />
        <SettingRow
          label="Example strategies"
          description="Five ready-made rule sets that each teach one idea, to test and change."
          control={
            <LinkButton href="/strategies" size="small">
              See examples
            </LinkButton>
          }
        />
      </SettingsGroup>

      <SettingsGroup title="About Strategy Lab">
        <SettingRow
          label="Free and open source"
          description="Strategy Lab is free to use, change and share. Ideas, bug reports and fixes are welcome on GitHub."
          control={
            <Button href={SOURCE_URL} target="_blank" rel="noopener" size="small">
              View source
            </Button>
          }
        />
        <SettingRow
          label="Support Strategy Lab"
          description="There's nothing to buy and nothing is locked. If the app helps you, you can chip in once or monthly toward its upkeep. Entirely optional."
          control={
            <Button href={SUPPORT_URL} target="_blank" rel="noopener" size="small">
              Chip in
            </Button>
          }
        />
      </SettingsGroup>
    </Stack>
  );
}
