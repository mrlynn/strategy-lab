import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { COLLECTIONS, jobsCollection, newsItemsCollection } from "@strategy-lab/db";
import { RunAction } from "@/components/settings/RunAction";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { EnvName, KeyChip, SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { getDb } from "@/lib/db";
import { keyStatuses } from "@/lib/settings";
import { clearJobHistory, clearNewsAi } from "../actions";

export const dynamic = "force-dynamic";

/** Is the database on this computer? Says so without showing the address (it can hold a password). */
function databasePlace(): string {
  const uri = process.env.MONGODB_URI ?? "";
  if (/^mongodb(\+srv)?:\/\/([^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])/.test(uri))
    return "MongoDB on this computer";
  if (uri.includes("mongodb.net")) return "your MongoDB Atlas cluster";
  return "your MongoDB database";
}

export default async function PrivacySettingsPage() {
  const db = getDb();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [readings, rollups, oldJobs] = await Promise.all([
    newsItemsCollection(db).countDocuments({ ai: { $exists: true } }),
    db.collection(COLLECTIONS.newsRollups).countDocuments({}),
    jobsCollection(db).countDocuments({
      status: { $in: ["complete", "failed"] },
      finishedAt: { $lt: weekAgo },
    }),
  ]);
  const keys = keyStatuses();
  const dbName = process.env.MONGODB_DB || "strategy_lab";

  return (
    <Stack spacing={3}>
      <SectionHeader id="privacy" />

      <SettingsGroup title="Where things live">
        <SettingRow
          label="Your data"
          description={`Strategies, tests, pots, holdings, notes and these settings are stored in ${databasePlace()}, in the "${dbName}" database. Only you can sign in to this app.`}
        />
        <SettingRow
          label="Keys and passwords"
          description={
            <>
              Kept only in <EnvName>.env.local</EnvName> on your computer. They&apos;re never saved
              in the database or sent to your browser; this page only checks whether each one is
              there. After changing one, restart the app (npm run dev).
            </>
          }
        />
        <SettingRow
          label="The AI"
          description="Runs on your computer through Ollama. Your questions, holdings and news never go to an AI company."
        />
        <SettingRow
          label="What goes out"
          description="Requests for prices and news (Alpaca, Finnhub), filings (the SEC, which sees your contact email) and Congress reports (House and Senate sites). Nothing about what you own is sent."
        />
      </SettingsGroup>

      <SettingsGroup
        title="Keys"
        description="Set means the app found it in .env.local. The keys themselves are never shown."
      >
        {keys.map((k) => (
          <SettingRow
            key={k.name}
            label={k.label}
            description={
              <>
                {k.usedFor}.{" "}
                {k.vars.map((v, i) => (
                  <span key={v}>
                    {i > 0 && " "}
                    <EnvName>{v}</EnvName>
                  </span>
                ))}
              </>
            }
            control={<KeyChip set={k.set} optional={k.needed === "optional"} />}
          />
        ))}
      </SettingsGroup>

      <SettingsGroup
        title="Clear saved things"
        footer="None of these touch your strategies, tests, pots, holdings or notes."
      >
        <SettingRow
          label="AI news readings"
          description={`${readings.toLocaleString()} news items read by the AI and ${rollups.toLocaleString()} stock summaries. Clear them to have the AI read everything afresh, for example after switching to a better model. The articles stay.`}
          control={
            <RunAction
              label="Clear readings"
              destructive
              action={clearNewsAi}
              confirm={{
                title: "Clear the AI's news readings?",
                body: "The articles stay. The AI reads them again on the next news check, which takes a while with many stocks.",
                yes: "Clear readings",
              }}
            />
          }
        />
        <SettingRow
          label="Background job history"
          description={`${oldJobs.toLocaleString()} finished downloads and tests older than a week, listed on the System page. Results of tests are kept either way.`}
          control={
            <RunAction
              label="Clear old jobs"
              destructive
              action={clearJobHistory}
              confirm={{
                title: "Clear old job history?",
                body: "Finished and failed background jobs older than a week are removed from the System page's list. Backtest results and downloaded prices are kept.",
                yes: "Clear history",
              }}
            />
          }
        />
      </SettingsGroup>

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Light or dark mode and folded page notes are remembered by this browser only.
      </Typography>
    </Stack>
  );
}
