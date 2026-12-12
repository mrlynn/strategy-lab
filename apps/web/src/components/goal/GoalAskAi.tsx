"use client";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useState } from "react";
import { AssistantChat } from "@/components/assistant/AssistantChat";

const QUESTIONS = [
  "Explain my goal page in plain English",
  "What's the trade-off between the faster and the safer paths here?",
  "How do the tickers I'm researching compare with just holding SPY?",
  "What would I need to believe for the aggressive path to make sense?",
];

/** Ask AI with the goal page as its fact sheet. Folded until opened. */
export function GoalAskAi() {
  const [open, setOpen] = useState(false);
  return (
    <Accordion expanded={open} onChange={(_, v) => setOpen(v)} variant="outlined">
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <AutoAwesome color="primary" />
          <div>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              Ask AI about my goal
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Plain-English answers using the numbers on this page: your goal, each path and the
              tickers you&apos;re researching. It explains trade-offs; it won&apos;t pick for you.
            </Typography>
          </div>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        {open && (
          <AssistantChat
            context={{ kind: "goal" }}
            suggestions={QUESTIONS}
            placeholder="Ask about your goal"
          />
        )}
      </AccordionDetails>
    </Accordion>
  );
}
