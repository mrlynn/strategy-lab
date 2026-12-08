"use client";

import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
  citedFacts,
  unsupportedNumbers,
  type AskEvent,
  type AssistantContext,
  type FactSheet,
} from "@strategy-lab/shared";
import { useRef, useState } from "react";
import { AnswerText } from "./AnswerText";
import { AssistantSetup, useAiStatus } from "./AssistantSetup";

interface Turn {
  question: string;
  answer: string;
  sheet: FactSheet | null;
  model?: string;
  error?: string;
  done: boolean;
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
          Data it was given: {turn.sheet.facts.length} facts worked out by the app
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

function TurnView({ turn }: { turn: Turn }) {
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
        {turn.answer ? (
          <AnswerText text={turn.answer} facts={facts} />
        ) : !turn.error && !turn.done ? (
          <Box sx={{ py: 1 }}>
            <Typography variant="caption" color="text.secondary">
              {turn.sheet
                ? `Thinking with ${turn.model ?? "the local model"}… (the first answer after a break loads the model, which can take a minute)`
                : "Working out the numbers…"}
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
        {turn.done && !turn.error && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            For learning, not advice. It explains the app&apos;s numbers about the past; it
            can&apos;t know what prices will do.
            {turn.model ? ` Answered by ${turn.model} on your Mac.` : ""}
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
export function AssistantChat({
  context,
  suggestions,
  placeholder = "Ask a question in your own words",
}: {
  context: AssistantContext;
  suggestions: string[];
  placeholder?: string;
}) {
  const { status, reload } = useAiStatus();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const busy = turns.some((t) => !t.done);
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
    setTurns((ts) => [...ts, { question: q, answer: "", sheet: null, done: false }]);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/assistant/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ context, question: q, history }),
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
        if (e.type === "facts") update(index, { sheet: e.sheet, model: e.model });
        else if (e.type === "text") update(index, (t) => ({ answer: t.answer + e.text }));
        else if (e.type === "error") update(index, { error: e.message, done: true });
        else update(index, { done: true });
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
  if (!status.available) return <AssistantSetup status={status} onRetry={reload} />;

  return (
    <Stack spacing={2}>
      {turns.map((t, i) => (
        <TurnView key={i} turn={t} />
      ))}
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
        Using {status.model} on your Mac. It sees only the numbers the app worked out, never the
        internet or news.
      </Typography>
    </Stack>
  );
}
