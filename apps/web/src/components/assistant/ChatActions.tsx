"use client";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState("");
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
      <Button
        size="small"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState("Copied");
          } catch {
            setState("Could not copy. Select the text and copy it manually.");
          }
        }}
      >
        {label}
      </Button>
      <Typography variant="caption" role="status">
        {state}
      </Typography>
    </Stack>
  );
}

export function exportChat(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "strategy-lab-chat.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
