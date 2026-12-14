import Stack from "@mui/material/Stack";
import { getConversation, listConversations, readyMyStockSymbols } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { AssistantWorkspace } from "@/components/assistant/AssistantWorkspace";
import { PageExplainer } from "@/components/PageExplainer";
import { Term } from "@/components/Term";
import { starterQuestions } from "@/lib/ai/starters";
import { getDb } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const db = getDb();
  const { c } = await searchParams;
  const [mine, chats, conversation, starters] = await Promise.all([
    readyMyStockSymbols(db),
    listConversations(db),
    c && /^[a-f0-9]{24}$/.test(c) ? getConversation(db, c) : null,
    starterQuestions(),
  ]);
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Ask AI"
          subtitle="A market advisor that runs on your computer. It looks things up in your data, explains what the numbers show, and tests your hunches on past prices."
        />
        <PageExplainer>
          A local AI model answers, but every number comes from the app: it looks up prices, trends,
          past falls, everything you own (stocks, retirement accounts, stock awards), your backtests
          and pots, Congress trades and stored news and filings, and cites each fact it uses. Hover
          a chip like F3 to see the fact, or click it to open where it came from. It can&apos;t see
          the future or the internet, so it lays out what the data says and what to weigh, and
          won&apos;t tell you what to buy. Give it an idea and it runs a quick{" "}
          <Term k="backtest">backtest</Term> and checks whether the result is real or just luck.
        </PageExplainer>
        <AssistantWorkspace
          mySymbols={mine}
          starters={starters}
          chats={chats}
          conversation={conversation}
        />
      </Stack>
    </AppShell>
  );
}
