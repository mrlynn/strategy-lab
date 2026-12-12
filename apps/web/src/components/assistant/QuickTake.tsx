"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { ChartDataset, Fact } from "@strategy-lab/shared";
import { AnswerText } from "./AnswerText";
import { CopyButton } from "./ChatActions";

/** Keep the first answer accessible as the full answer takes over. */
export function QuickTake({
  text,
  model,
  answerStarted,
  done,
  failed,
  facts,
  charts,
}: {
  text?: string;
  model?: string;
  answerStarted: boolean;
  done: boolean;
  failed?: boolean;
  facts: Fact[];
  charts?: ReadonlyMap<string, ChartDataset>;
}) {
  if (!text) return null;
  const primary = !answerStarted && (!done || failed);
  return (
    <Box
      component="details"
      key={primary ? "preview" : "archived"}
      open={primary}
      sx={{
        mb: 1.5,
        borderLeft: 2,
        borderColor: "divider",
        pl: 1.5,
        "& summary": {
          cursor: "pointer",
          color: "text.secondary",
          typography: "caption",
          py: 0.75,
        },
        "& summary:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: 2,
        },
      }}
    >
      <Box component="summary">Quick take{model ? ` from ${model}` : ""}</Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
        Initial overview from the quick model. The full answer may refine it.
      </Typography>
      <AnswerText text={text} facts={facts} charts={charts} />
      <CopyButton text={text} label="Copy quick take" />
    </Box>
  );
}
