"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import {
  placedCharts,
  type AskEvent,
  type ChartDataset,
  type Fact,
  type NextStep,
} from "@strategy-lab/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TextLink } from "@/components/links";
import { AnswerChart } from "./AnswerChart";
import { NextSteps, Steps } from "./AssistantChat";
import { AnswerText } from "./AnswerText";

interface State {
  answer: string;
  steps: string[];
  facts: Fact[];
  datasets: ChartDataset[];
  next: NextStep[];
  model: string | null;
  error: string | null;
  done: boolean;
}

const EMPTY: State = {
  answer: "",
  steps: [],
  facts: [],
  datasets: [],
  next: [],
  model: null,
  error: null,
  done: false,
};

/**
 * The morning briefing on Today ("today"), or the market hub's "Today's story"
 * ("market"): written by the local model the first time the page is opened
 * after new prices, then kept for that day. `children` go under the text
 * (the hub puts the headlines there).
 */
export function BriefingCard({
  kind = "today",
  children,
}: {
  kind?: "today" | "market";
  children?: React.ReactNode;
} = {}) {
  const [s, setS] = useState<State>(EMPTY);
  const started = useRef(false);

  const run = useCallback(
    async (force: boolean) => {
      setS(EMPTY);
      try {
        const q = new URLSearchParams({
          ...(force ? { force: "1" } : {}),
          ...(kind === "market" ? { kind } : {}),
        }).toString();
        const res = await fetch(`/api/assistant/briefing${q ? `?${q}` : ""}`, {
          method: "POST",
        });
        if (!res.ok || !res.body) {
          setS((x) => ({
            ...x,
            error: `Couldn't write the briefing (${res.status}).`,
            done: true,
          }));
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        const handle = (line: string) => {
          if (!line.trim()) return;
          const e = JSON.parse(line) as AskEvent;
          setS((x) => {
            switch (e.type) {
              case "facts":
                return { ...x, facts: e.sheet.facts, model: e.model };
              case "step":
                return { ...x, steps: [...x.steps, e.text] };
              case "facts-add":
                return {
                  ...x,
                  facts: [...x.facts, ...e.facts],
                  datasets: [...x.datasets, ...(e.datasets ?? [])],
                  next: [...x.next, ...(e.steps ?? [])],
                };
              case "retract":
                return { ...x, answer: "" };
              case "text":
                return { ...x, answer: x.answer + e.text };
              case "error":
                return { ...x, error: e.message, done: true };
              case "done":
                return { ...x, done: true };
              default:
                return x;
            }
          });
        };
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            handle(buf.slice(0, nl));
            buf = buf.slice(nl + 1);
          }
        }
        handle(buf);
        setS((x) => ({ ...x, done: true }));
      } catch (e) {
        setS((x) => ({ ...x, error: e instanceof Error ? e.message : String(e), done: true }));
      }
    },
    [kind],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run(false);
  }, [run]);

  const charts = useMemo(() => new Map(s.datasets.map((d) => [d.id, d])), [s.datasets]);
  const fallback = s.done && !placedCharts(s.answer).length ? s.datasets[0] : undefined;

  return (
    <Card>
      <CardContent>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1.5 }}>
          <AutoAwesome color="primary" />
          <Typography variant="h2" sx={{ flexGrow: 1 }}>
            {kind === "market" ? "Today’s story" : "Morning briefing"}
          </Typography>
          {s.done && !s.error && (
            <Button size="small" onClick={() => void run(true)}>
              Write it again
            </Button>
          )}
        </Stack>
        <Steps turn={s} />
        {s.error ? (
          <Alert severity="info" variant="outlined">
            {s.error} You can turn the briefing off in{" "}
            <TextLink href="/settings/ai">Settings › Ask AI</TextLink>.
          </Alert>
        ) : s.answer ? (
          <AnswerText text={s.answer} facts={s.facts} charts={charts} />
        ) : (
          !s.done && (
            <>
              <Typography variant="caption" color="text.secondary">
                {s.steps.length
                  ? kind === "market"
                    ? "Working out why the market moved…"
                    : "Writing your briefing…"
                  : kind === "market"
                    ? "Reading the market and its headlines (written once a day, on your computer)…"
                    : "Getting your briefing ready (written once a day, on your computer)…"}
              </Typography>
              <LinearProgress sx={{ mt: 0.5 }} />
            </>
          )
        )}
        {fallback && <AnswerChart d={fallback} />}
        {kind !== "market" && s.done && !s.error && <NextSteps steps={s.next} />}
        {children}
        {s.done && !s.error && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            Written by {s.model ?? "the local model"} from the app&apos;s own numbers. For learning,
            not advice. Ask follow-ups on <TextLink href="/assistant">Ask AI</TextLink>.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
