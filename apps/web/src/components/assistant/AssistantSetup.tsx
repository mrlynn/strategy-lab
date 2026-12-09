"use client";

import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";

export interface AiStatusView {
  available: boolean;
  host: string;
  model: string | null;
  installed: string[];
  problem?: string;
  /** Set when a paid cloud model answers Ask AI (switched on, with a key). */
  cloud?: { label: string; monthlyCap: number; spent: number } | null;
}

/** Fetches whether the local model is reachable. `null` while loading. */
export function useAiStatus() {
  const [status, setStatus] = useState<AiStatusView | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/assistant/status", { cache: "no-store" });
      setStatus((await res.json()) as AiStatusView);
    } catch {
      setStatus({
        available: false,
        host: "",
        model: null,
        installed: [],
        problem: "Couldn't ask the app about the model.",
      });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { status, reload: load };
}

/** What to do when Ollama isn't running or has no model. */
export function AssistantSetup({ status, onRetry }: { status: AiStatusView; onRetry: () => void }) {
  return (
    <Alert severity="info" variant="outlined">
      <AlertTitle>The assistant runs on your computer, and it isn&apos;t answering yet</AlertTitle>
      <Typography variant="body2" sx={{ mb: 1 }}>
        {status.problem}
      </Typography>
      <Typography variant="body2" component="div">
        It uses Ollama, the same free app the name generator uses. Nothing you ask leaves your
        computer.
        <Box component="ol" sx={{ my: 1, pl: 2.5 }}>
          <li>
            Open the Ollama app (or run <code>ollama serve</code> in a terminal).
          </li>
          <li>
            If you don&apos;t have a model yet: <code>ollama pull qwen4</code> (big and best) or{" "}
            <code>ollama pull qwen3:8b</code> (smaller, quicker).
          </li>
          <li>
            Optional, in <code>.env.local</code>: <code>AI_MODEL=qwen4:latest</code> to pick the
            model, <code>OLLAMA_HOST</code> if Ollama runs elsewhere.
          </li>
        </Box>
      </Typography>
      <Button size="small" variant="outlined" onClick={onRetry}>
        Check again
      </Button>
    </Alert>
  );
}
