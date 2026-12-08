"use client";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useState } from "react";
import { AssistantChat } from "./AssistantChat";
import { STOCK_QUESTIONS } from "./AssistantWorkspace";
import { HunchTester } from "./HunchTester";

const RUN_QUESTIONS = [
  "Explain this result in plain English",
  "Did it hold up in the later test period, or only in the earlier part?",
  "Was it worth it compared with just holding?",
  "Why did the trades end the way they did?",
];

/**
 * "Ask AI" on a stock page or a backtest result. Folded until opened, so the
 * page doesn't wait on the local model.
 */
export function AskAiCard(props: { symbol: string } | { runId: string }) {
  const [open, setOpen] = useState(false);
  const isStock = "symbol" in props;
  return (
    <Accordion expanded={open} onChange={(_, v) => setOpen(v)} variant="outlined">
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <AutoAwesome color="primary" />
          <div>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {isStock ? `Ask AI about ${props.symbol}` : "Ask AI about this result"}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {isStock
                ? "Plain-English answers from the numbers on this page, plus how similar moments went before. Or test a hunch."
                : "Plain-English answers about what these rules did, from the numbers on this page."}
            </Typography>
          </div>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        {open && (
          <Stack spacing={3}>
            {isStock ? (
              <>
                <AssistantChat
                  context={{ kind: "stock", symbol: props.symbol }}
                  suggestions={STOCK_QUESTIONS(props.symbol)}
                  placeholder={`Ask about ${props.symbol}`}
                />
                <Stack spacing={1}>
                  <Typography variant="subtitle2">Test a hunch on {props.symbol}</Typography>
                  <HunchTester symbols={[props.symbol]} />
                </Stack>
              </>
            ) : (
              <AssistantChat
                context={{ kind: "run", runId: props.runId }}
                suggestions={RUN_QUESTIONS}
              />
            )}
          </Stack>
        )}
      </AccordionDetails>
    </Accordion>
  );
}
