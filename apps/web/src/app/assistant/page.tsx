import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { readyMyStockSymbols } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { AssistantWorkspace } from "@/components/assistant/AssistantWorkspace";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const mine = await readyMyStockSymbols(getDb());
  return (
    <AppShell>
      <Stack spacing={3}>
        <div>
          <Typography variant="h1">Ask AI</Typography>
          <Typography color="text.secondary">
            A research helper that runs on your Mac. It explains what the numbers show and turns
            your hunches into rules you can test.
          </Typography>
        </div>
        <PageExplainer>
          The app works out the numbers (trends, swings, drops, indicators, how similar moments went
          in the past) and hands them to a local AI model, which explains them in plain words and
          cites each number it uses. It can&apos;t see the future, the news, or anything the app
          didn&apos;t calculate, so it won&apos;t tell you what to buy. When you have a hunch, “Test
          a hunch” turns it into rules and runs a <Term k="backtest">backtest</Term>, so you can see
          whether it would actually have worked.
        </PageExplainer>
        <AssistantWorkspace mySymbols={mine} />
      </Stack>
    </AppShell>
  );
}
