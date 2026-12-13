"use client";

import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LabMark } from "./LabMark";

/**
 * A background job's progress (a backtest, a rule test): the lab mark filling
 * up like a flask, beside the exact bar and the worker's own words.
 * `percent` undefined means it's waiting in the queue, so the flask just brews.
 */
export function JobProgress({
  percent,
  caption,
  failed = false,
  done = false,
}: {
  percent?: number;
  caption: React.ReactNode;
  failed?: boolean;
  done?: boolean;
}) {
  const waiting = percent === undefined;
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
      <LabMark
        size={36}
        animation={failed || done ? "none" : "brew"}
        progress={waiting ? undefined : done ? 100 : percent}
        label={typeof caption === "string" ? caption : "Progress"}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <LinearProgress
          variant={waiting ? "indeterminate" : "determinate"}
          value={done ? 100 : (percent ?? 0)}
          color={failed ? "error" : "primary"}
          aria-hidden
        />
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {caption}
        </Typography>
      </Box>
    </Stack>
  );
}
