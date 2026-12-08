import Stack from "@mui/material/Stack";
import { followedNewsSymbols, newsIncludeCounts, newsStatus } from "@strategy-lab/db";
import { SectionHeader } from "@/components/settings/SectionHeader";
import { getDb } from "@/lib/db";
import { keyStatus, loadSettings } from "@/lib/settings";
import { NewsForm } from "./NewsForm";

export const dynamic = "force-dynamic";

export default async function NewsSettingsPage() {
  const db = getDb();
  const settings = await loadSettings();
  const [counts, status, symbols] = await Promise.all([
    newsIncludeCounts(db),
    newsStatus(db),
    followedNewsSymbols(db, new Date(), settings.news.include),
  ]);
  return (
    <Stack spacing={3}>
      <SectionHeader id="news" />
      <NewsForm
        initial={settings.news}
        keys={{
          alpaca: keyStatus("alpaca").set,
          sec: keyStatus("sec").set,
          finnhub: keyStatus("finnhub").set,
        }}
        counts={counts}
        total={symbols.length}
        lastRunAt={status?.lastRunAt?.toISOString() ?? null}
        refreshAt={settings.data.refreshAt}
        dataNightly={settings.data.nightly}
      />
    </Stack>
  );
}
