import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import type { Idea } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { HunchTester } from "@/components/assistant/HunchTester";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { Term } from "@/components/Term";
import { ideaSchema } from "@/lib/ai/prompts";
import { decodeIdea } from "@/lib/idea-link";

export const dynamic = "force-dynamic";

export default async function IdeasPage({
  searchParams,
}: {
  searchParams: Promise<{ idea?: string }>;
}) {
  const { idea: raw } = await searchParams;
  const parsed = raw ? ideaSchema.safeParse(decodeIdea(raw)) : null;
  const idea: Idea | null = parsed?.success ? parsed.data : null;
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Idea to test"
          subtitle="Describe a trading idea in your own words. The local AI writes it as exact rules, the app tests them on years of past prices, and then checks whether the result is real or just luck."
        />
        <PageExplainer>
          A good-looking <Term k="backtest">backtest</Term> can be a trap: rules tuned until they
          fit the past usually stop working on new prices. That&apos;s called{" "}
          <Term k="overfitting">overfitting</Term>. So after the test, the app looks at the idea
          from five angles: the later years it wasn&apos;t tuned on, whether there were enough
          trades, whether slightly different numbers still work, whether one lucky year carried it,
          and whether it works on other tickers. Everything runs on your computer.
        </PageExplainer>
        <Card>
          <CardContent>
            <HunchTester initialIdea={idea} />
          </CardContent>
        </Card>
      </Stack>
    </AppShell>
  );
}
