"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Conversation, ConversationSummary } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChatList } from "./ChatList";
import { AssistantChat } from "./AssistantChat";
import { HunchTester } from "./HunchTester";

export const STOCK_QUESTIONS = (s: string) => [
  `What's the trend for ${s} right now, in plain English?`,
  `How risky is ${s} compared with the S&P 500?`,
  `Is anything unusual happening with ${s}?`,
  `What happened in the past after setups like today's?`,
];

const OVERVIEW_QUESTIONS = [
  "Which of my stocks are in uptrends and which in downtrends?",
  "Which of my stocks swing the most, and what does that mean?",
  "Are any of my stocks showing a setup right now? How did that setup go before?",
  "How are my stocks doing compared with the S&P 500 this year?",
  "How spread out is my money? Is a lot of it in one stock?",
];

/** The /assistant page: ask anything, all my stocks, one stock, or testing a hunch. */
export function AssistantWorkspace({
  mySymbols,
  starters,
  chats,
  conversation,
}: {
  mySymbols: string[];
  /** Starter questions, some built from your data. */
  starters: string[];
  chats: ConversationSummary[];
  /** The saved chat opened with ?c=, if any. */
  conversation: Conversation | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(0);
  // The chat being typed in right now. Its id arrives with the first answer; the
  // page then reloads its list, and this keeps the open chat from restarting.
  const [liveId, setLiveId] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const shownId = conversation?.id ?? null;
  const live = !conversation || conversation.id === liveId;
  const chatKey = live ? `live-${epoch}` : conversation.id;
  const activeId = live ? liveId : shownId;
  const [ticker, setTicker] = useState(mySymbols[0] ?? "SPY");
  const [symbol, setSymbol] = useState(mySymbols[0] ?? "SPY");
  return (
    <Card>
      <Tabs value={tab} onChange={(_, v: number) => setTab(v)} sx={{ mx: 2.5, mt: 2.5 }}>
        <Tab label="Ask anything" />
        <Tab label="My stocks" />
        <Tab label="One stock" />
        <Tab label="Test an idea" />
      </Tabs>
      <CardContent>
        {tab === 0 && (
          <Stack direction={{ xs: "column", md: "row" }} spacing={3}>
            <Box sx={{ width: { md: 250 }, flexShrink: 0 }}>
              <ChatList
                chats={chats}
                activeId={activeId}
                onNew={() => {
                  setLiveId(null);
                  setEpoch((e) => e + 1);
                  router.push("/assistant", { scroll: false });
                }}
                onOpen={(id) => router.push(`/assistant?c=${id}`, { scroll: false })}
              />
            </Box>
            <Stack spacing={2} sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary">
                Ask about any stock, the market, everything you own (stocks, retirement accounts,
                stock awards), your backtests and pots, Congress trades or the news and filings. It
                looks up what it needs in the app, shows each step, draws charts from your data and
                cites every number.
              </Typography>
              <AssistantChat
                key={chatKey}
                context={live ? { kind: "general" } : conversation.context}
                conversation={live ? null : conversation}
                suggestions={starters}
                placeholder="Ask anything about markets, your stocks or your ideas"
                onSaved={(id) => {
                  setLiveId(id);
                  window.history.replaceState(null, "", `/assistant?c=${id}`);
                }}
                onAnswered={() => router.refresh()}
              />
            </Stack>
          </Stack>
        )}
        {tab === 1 && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Questions about all the stocks on your list (and any with a price alert) at once:
              trends, risk, and which ones show a common chart setup today.
            </Typography>
            <AssistantChat context={{ kind: "overview" }} suggestions={OVERVIEW_QUESTIONS} />
          </Stack>
        )}
        {tab === 2 && (
          <Stack spacing={2}>
            <Stack
              direction="row"
              spacing={1}
              component="form"
              onSubmit={(e) => {
                e.preventDefault();
                const t = ticker.trim().toUpperCase();
                if (/^[A-Z][A-Z.]{0,5}$/.test(t)) setSymbol(t);
              }}
            >
              <TextField
                size="small"
                label="Ticker"
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                sx={{ width: 140 }}
              />
              <Button type="submit" variant="outlined">
                Switch
              </Button>
              <Box sx={{ flexGrow: 1 }} />
            </Stack>
            <AssistantChat
              key={symbol}
              context={{ kind: "stock", symbol }}
              suggestions={STOCK_QUESTIONS(symbol)}
              placeholder={`Ask about ${symbol}`}
            />
          </Stack>
        )}
        {tab === 3 && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Describe a buying or selling idea in your own words. The assistant writes it as exact
              rules, you check them, and the backtester shows what those rules would have done on
              years of past prices, compared with just holding. Then it checks whether the result is
              real or just a lucky fit to the past.
            </Typography>
            <HunchTester />
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
