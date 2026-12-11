"use client";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
  citedFacts,
  sourceLinks,
  unsupportedNumbers,
  placedCharts,
  type AskEvent,
  type AssistantContext,
  type ChartDataset,
  type Conversation,
  type FactSheet,
  type NextStep,
} from "@strategy-lab/shared";
import { runIdea } from "@/app/assistant/actions";
import { LinkButton, TextLink } from "@/components/links";
import { AnswerChart } from "./AnswerChart";
import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import { AnswerText } from "./AnswerText";
import CloudOutlined from "@mui/icons-material/CloudOutlined";
import { AssistantSetup, useAiStatus } from "./AssistantSetup";

interface Turn {
  question: string;
  answer: string;
  sheet: FactSheet | null;
  /** Lookups the model made, in order ("Reading NVDA's prices and setups"). */
  steps: string[];
  /** Charts those lookups made. */
  datasets: ChartDataset[];
  /** Next steps the app offers under the answer. */
  next: NextStep[];
  model?: string;
  /** A paid cloud model wrote it. */
  cloud?: boolean;
  /** Why the cloud model wasn't used this time. */
  notice?: string;
  error?: string;
  done: boolean;
}

/** What the model looked up, ticked off as it goes. */
export function Steps({ turn }: { turn: Pick<Turn, "steps" | "done" | "answer"> }) {
  if (!turn.steps.length) return null;
  const working = !turn.done && !turn.answer;
  return (
    <Stack spacing={0.25} sx={{ mb: 1 }}>
      {turn.steps.map((s, i) => {
        const running = working && i === turn.steps.length - 1;
        return (
          <Stack key={i} direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
            {running ? (
              <CircularProgress size={12} sx={{ mx: "2px" }} />
            ) : (
              <CheckCircleOutline sx={{ fontSize: 16 }} color="success" />
            )}
            <Typography variant="caption" color="text.secondary">
              {s}
              {running ? "…" : ""}
            </Typography>
          </Stack>
        );
      })}
    </Stack>
  );
}

/** "Prices · What I own": where the cited facts came from, linked to where to see them. */
function Sources({ turn }: { turn: Turn }) {
  const links = sourceLinks(turn.sheet?.facts ?? [], citedFacts(turn.answer));
  if (!links.length) return null;
  return (
    <>
      Sources:{" "}
      {links.map((l, i) => (
        <Fragment key={`${l.label}-${i}`}>
          {i > 0 && " · "}
          {l.href ? (
            l.external ? (
              <Link href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label}
              </Link>
            ) : (
              <TextLink href={l.href}>{l.label}</TextLink>
            )
          ) : (
            l.label
          )}
        </Fragment>
      ))}
      .{" "}
    </>
  );
}

/** The facts behind an answer: the ones it cited first, then the rest. */
function DataUsed({ turn }: { turn: Turn }) {
  if (!turn.sheet) return null;
  const cited = new Set(citedFacts(turn.answer));
  const facts = [...turn.sheet.facts].sort(
    (a, b) => Number(cited.has(b.id)) - Number(cited.has(a.id)),
  );
  return (
    <Accordion
      disableGutters
      elevation={0}
      sx={{ bgcolor: "transparent", "&:before": { display: "none" } }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: 0 }}>
        <Typography variant="caption" color="text.secondary">
          Facts behind this answer: {turn.sheet.facts.length} worked out by the app
          {turn.sheet.asOf ? `, prices through ${turn.sheet.asOf}` : ""}
          {cited.size ? ` (${cited.size} cited)` : ""}
        </Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0 }}>
        <Stack spacing={0.5}>
          {facts.map((f) => (
            <Typography key={f.id} variant="caption" sx={{ opacity: cited.has(f.id) ? 1 : 0.65 }}>
              <strong>{f.id}</strong> {f.label}: {f.value}
            </Typography>
          ))}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

/** Buttons under an answer: pages to open, or saving a rule it tested. */
export function NextSteps({ steps }: { steps: NextStep[] }) {
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<Record<string, string>>({});
  if (!steps.length) return null;
  return (
    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, mt: 1 }}>
      {steps.slice(0, 5).map((s) =>
        s.kind === "link" ? (
          <LinkButton key={s.href} href={s.href} size="small" variant="outlined">
            {s.label}
          </LinkButton>
        ) : saved[s.label] ? (
          <Typography
            key={s.label}
            variant="caption"
            color="text.secondary"
            sx={{ alignSelf: "center" }}
          >
            {saved[s.label]}
          </Typography>
        ) : (
          <Button
            key={s.label}
            size="small"
            variant="contained"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await runIdea(s.idea);
                setSaved((m) => ({
                  ...m,
                  [s.label]: r.ok
                    ? "Saved as a strategy. The full backtest is running; find it under Runs."
                    : r.error,
                }));
              })
            }
          >
            {s.label}
          </Button>
        ),
      )}
    </Stack>
  );
}

function TurnView({ turn, charts }: { turn: Turn; charts: ReadonlyMap<string, ChartDataset> }) {
  const facts = turn.sheet?.facts ?? [];
  const odd = turn.done && !turn.error ? unsupportedNumbers(turn.answer, facts, turn.question) : [];
  const badCites = turn.done
    ? citedFacts(turn.answer).filter((id) => !facts.some((f) => f.id === id))
    : [];
  return (
    <Stack spacing={1}>
      <Box sx={{ alignSelf: "flex-end", maxWidth: "85%" }}>
        <Paper variant="outlined" sx={{ px: 1.5, py: 1, bgcolor: "action.hover" }}>
          <Typography variant="body2">{turn.question}</Typography>
        </Paper>
      </Box>
      <Box>
        {(turn.cloud || turn.model?.endsWith("(cloud)")) && (
          <Chip
            size="small"
            variant="outlined"
            icon={<CloudOutlined />}
            label={`Used the cloud: ${turn.model?.replace(/ \(cloud\)$/, "") ?? "Claude"}`}
            sx={{ mb: 0.5 }}
          />
        )}
        <Steps turn={turn} />
        {turn.answer ? (
          <AnswerText text={turn.answer} facts={facts} charts={charts} />
        ) : !turn.error && !turn.done ? (
          <Box sx={{ py: 1 }}>
            <Typography variant="caption" color="text.secondary">
              {!turn.sheet
                ? "Working out the numbers…"
                : turn.steps.length
                  ? "Reading what it found…"
                  : `Thinking with ${turn.model ?? "the local model"}… (the first answer after a break loads the model, which can take a minute)`}
            </Typography>
            <LinearProgress sx={{ mt: 0.5 }} />
          </Box>
        ) : null}
        {turn.error && <Alert severity="warning">{turn.error}</Alert>}
        {(odd.length > 0 || badCites.length > 0) && (
          <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
            Double-check this answer:{" "}
            {odd.length > 0 &&
              `it mentions ${odd.join(", ")}, which ${odd.length > 1 ? "aren't" : "isn't"} in the data it was given. `}
            {badCites.length > 0 && `It cites ${badCites.join(", ")}, which don't exist.`} Local
            models sometimes make numbers up; the facts below are the real ones.
          </Alert>
        )}
        {turn.done && !turn.error && !placedCharts(turn.answer).length && turn.datasets[0] && (
          // The model didn't place a chart: show the first one its lookups made.
          <AnswerChart d={turn.datasets[0]} caption="A chart from what it looked up" />
        )}
        {turn.done && !turn.error && <NextSteps steps={turn.next} />}
        {turn.done && !turn.error && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            <Sources turn={turn} />
            For learning, not advice. It explains the app&apos;s numbers about the past; it
            can&apos;t know what prices will do.
            {turn.model
              ? turn.cloud || turn.model.endsWith("(cloud)")
                ? ` Answered by ${turn.model.replace(/ \(cloud\)$/, "")} in the cloud.`
                : ` Answered by ${turn.model} on your Mac.`
              : ""}
          </Typography>
        )}
        {turn.done && turn.notice && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            {turn.notice}
          </Typography>
        )}
        <DataUsed turn={turn} />
      </Box>
    </Stack>
  );
}

/**
 * Ask the local model about a stock, a backtest, or all your stocks. It only
 * sees numbers the app computed, and cites them.
 */
/** A saved conversation's turns, as the chat shows them. */
function savedTurns(c: Conversation): Turn[] {
  const n = (id: string) => Number(id.slice(1));
  return c.turns.map((t) => ({
    question: t.question,
    answer: t.answer,
    sheet: {
      title: c.sheetTitle,
      asOf: c.asOf,
      facts: t.lastFact ? c.facts.filter((f) => n(f.id) <= n(t.lastFact!)) : [],
    },
    steps: t.steps,
    datasets: t.datasets,
    next: t.next,
    model: t.model,
    done: true,
  }));
}

export function AssistantChat({
  context,
  suggestions,
  placeholder = "Ask a question in your own words",
  conversation,
  onSaved,
  onAnswered,
}: {
  context: AssistantContext;
  suggestions: string[];
  placeholder?: string;
  /** A saved conversation to carry on. */
  conversation?: Conversation | null;
  /** Called with the saved conversation's id once the first answer starts. */
  onSaved?: (id: string) => void;
  /** Called after each answer is finished (and saved). */
  onAnswered?: () => void;
}) {
  const { status, reload } = useAiStatus();
  const [turns, setTurns] = useState<Turn[]>(() => (conversation ? savedTurns(conversation) : []));
  const [conversationId, setConversationId] = useState<string | null>(conversation?.id ?? null);
  const savedCount = conversation?.turns.length ?? 0;
  const [input, setInput] = useState("");
  const busy = turns.some((t) => !t.done);
  // Every chart in the conversation, so a follow-up can show an earlier one again.
  const charts = useMemo(
    () => new Map(turns.flatMap((t) => t.datasets.map((d) => [d.id, d] as const))),
    [turns],
  );
  const abort = useRef<AbortController | null>(null);

  const update = (i: number, patch: Partial<Turn> | ((t: Turn) => Partial<Turn>)) =>
    setTurns((ts) =>
      ts.map((t, k) =>
        k === i ? { ...t, ...(typeof patch === "function" ? patch(t) : patch) } : t,
      ),
    );

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    const index = turns.length;
    const history = turns
      .filter((t) => t.done && !t.error)
      .flatMap((t) => [
        { role: "user" as const, content: t.question },
        { role: "assistant" as const, content: t.answer },
      ]);
    // The facts so far go along, so the ids earlier answers cite keep their meaning.
    const lastSheet = [...turns].reverse().find((t) => t.done && !t.error && t.sheet)?.sheet;
    const priorFacts = lastSheet?.facts.slice(-400);
    const chartCount = turns.reduce((n, t) => n + t.datasets.length, 0);
    setTurns((ts) => [
      ...ts,
      { question: q, answer: "", sheet: null, steps: [], datasets: [], next: [], done: false },
    ]);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/assistant/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          context,
          question: q,
          history,
          priorFacts,
          chartCount,
          ...(conversationId ? { conversationId } : {}),
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        update(index, { error: `The app couldn't answer (${res.status}).`, done: true });
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      const handle = (line: string) => {
        if (!line.trim()) return;
        const e = JSON.parse(line) as AskEvent;
        if (e.type === "facts")
          update(index, {
            sheet: e.sheet,
            model: e.model,
            ...(e.cloud ? { cloud: true } : {}),
            ...(e.notice ? { notice: e.notice } : {}),
          });
        else if (e.type === "conversation") {
          if (e.id !== conversationId) {
            setConversationId(e.id);
            onSaved?.(e.id);
          }
        } else if (e.type === "step") update(index, (t) => ({ steps: [...t.steps, e.text] }));
        else if (e.type === "facts-add")
          update(index, (t) => ({
            ...(t.sheet ? { sheet: { ...t.sheet, facts: [...t.sheet.facts, ...e.facts] } } : {}),
            datasets: [...t.datasets, ...(e.datasets ?? [])],
            next: [...t.next, ...(e.steps ?? [])],
          }));
        else if (e.type === "retract") update(index, { answer: "" });
        else if (e.type === "text") update(index, (t) => ({ answer: t.answer + e.text }));
        else if (e.type === "error") update(index, { error: e.message, done: true });
        else {
          update(index, { done: true });
          onAnswered?.();
        }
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
      update(index, { done: true });
    } catch (e) {
      update(index, {
        error: ctrl.signal.aborted ? "Stopped." : e instanceof Error ? e.message : String(e),
        done: true,
      });
    }
  }

  if (!status)
    return (
      <Typography variant="body2" color="text.secondary">
        Checking for the local model…
      </Typography>
    );
  if (!status.available && !status.cloud)
    return <AssistantSetup status={status} onRetry={reload} />;

  return (
    <Stack spacing={2}>
      {turns.map((t, i) => (
        <TurnView key={i} turn={t} charts={charts} />
      ))}
      {savedCount > 0 && turns.length === savedCount && !busy && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Chip
            color="primary"
            variant="outlined"
            clickable
            label={`What's changed since ${conversation!.updatedAt.slice(0, 10)}?`}
            onClick={() =>
              void ask(
                `What has changed since ${conversation!.updatedAt.slice(0, 10)} in what we talked about? Look the same things up again and compare with the earlier facts.`,
              )
            }
          />
          <Typography variant="caption" color="text.secondary">
            Looks the same things up again and says what moved.
          </Typography>
        </Stack>
      )}
      {turns.length === 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
          {suggestions.map((s) => (
            <Chip key={s} label={s} onClick={() => void ask(s)} variant="outlined" clickable />
          ))}
        </Stack>
      )}
      <Stack
        direction="row"
        spacing={1}
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
      >
        <TextField
          fullWidth
          size="small"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          disabled={busy}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
        {busy ? (
          <Button variant="outlined" onClick={() => abort.current?.abort()}>
            Stop
          </Button>
        ) : (
          <Button type="submit" variant="contained" disabled={!input.trim()}>
            Ask
          </Button>
        )}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {status.cloud ? (
          <>
            Using {status.cloud.label} in the cloud (paid: $
            {status.cloud.spent.toFixed(status.cloud.spent > 0 && status.cloud.spent < 0.1 ? 3 : 2)}{" "}
            of ${status.cloud.monthlyCap.toFixed(2)} used this month; change it in Settings &gt; Ask
            AI).
          </>
        ) : (
          <>Using {status.model} on your Mac.</>
        )}{" "}
        It looks things up in this app&apos;s own data (prices, everything you own including
        retirement accounts and stock awards, backtests, Congress trades, stored news and filings),
        never the internet, and cites every number with a link to where it came from.
      </Typography>
    </Stack>
  );
}
