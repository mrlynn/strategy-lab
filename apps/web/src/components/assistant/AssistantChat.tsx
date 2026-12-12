"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import ListAltIcon from "@mui/icons-material/ListAltOutlined";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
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
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnswerText } from "./AnswerText";
import CloudOutlined from "@mui/icons-material/CloudOutlined";
import { AssistantSetup, useAiStatus } from "./AssistantSetup";

import { ChatComposer, AttachmentPreview } from "./ChatComposer";
import { CopyButton, exportChat } from "./ChatActions";
import { type ChatAttachment } from "@/lib/ai/attachments";

interface Turn {
  attachments?: ChatAttachment[];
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
  /** When the question was asked (ms), for the elapsed-time counter. */
  startedAt?: number;
  /** How many facts the sheet had before this question's lookups. */
  baseFacts?: number;
  /** The main model is being read into memory. */
  loading?: boolean;
  quickModel?: string;
  /** The small model's quick first take. */
  draft?: string;
  /** The main model's reasoning so far (thinking models). */
  thinking?: string;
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

/**
 * The facts behind an answer, out of the way: a small link that opens them in
 * a side panel, the cited ones first.
 */
function FactsLink({ turn }: { turn: Turn }) {
  const [open, setOpen] = useState(false);
  if (!turn.sheet?.facts.length) return null;
  const cited = new Set(citedFacts(turn.answer));
  const facts = [...turn.sheet.facts].sort(
    (a, b) => Number(cited.has(b.id)) - Number(cited.has(a.id)),
  );
  return (
    <>
      <Link
        component="button"
        type="button"
        variant="caption"
        color="text.secondary"
        underline="hover"
        onClick={() => setOpen(true)}
        sx={{ verticalAlign: "baseline", display: "inline-flex", alignItems: "center", gap: 0.25 }}
      >
        <ListAltIcon sx={{ fontSize: 14 }} />
        {facts.length} facts behind this
      </Link>
      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{ paper: { sx: { width: { xs: "100%", sm: 440 }, p: 2.5 } } }}
      >
        <Stack direction="row" sx={{ alignItems: "center", mb: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, flexGrow: 1 }}>
            Facts behind this answer
          </Typography>
          <IconButton size="small" onClick={() => setOpen(false)} aria-label="Close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
          {facts.length} worked out by the app
          {turn.sheet.asOf ? `, prices through ${turn.sheet.asOf}` : ""}
          {cited.size ? `. The ${cited.size} it cited come first.` : "."}
        </Typography>
        <Stack spacing={1.25}>
          {facts.map((f) => (
            <Box key={f.id} sx={{ opacity: cited.has(f.id) ? 1 : 0.7 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                <strong>{f.id}</strong> · {f.label}
                {f.source ? ` · ${f.source}` : ""}
              </Typography>
              <Typography variant="body2">
                {f.href ? (
                  /^https?:/.test(f.href) ? (
                    <Link href={f.href} target="_blank" rel="noopener noreferrer">
                      {f.value}
                    </Link>
                  ) : (
                    <TextLink href={f.href}>{f.value}</TextLink>
                  )
                ) : (
                  f.value
                )}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Drawer>
    </>
  );
}

/** Seconds since `from`, ticking while `on`. */
function useElapsed(from: number | undefined, on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return from ? Math.max(0, Math.round((now - from) / 1000)) : 0;
}

/**
 * What shows while the answer is on its way, so the wait is never blank: what
 * stage it's at and for how long, the quick model's first take (or the facts
 * found so far), and a faint line of the big model's thinking.
 */
function Working({ turn }: { turn: Turn }) {
  const secs = useElapsed(turn.startedAt, true);
  const facts = turn.sheet?.facts ?? [];
  const found = facts.slice(turn.baseFacts ?? facts.length).slice(-4);
  const model = turn.model ?? "the local model";
  const status = !turn.sheet
    ? "Working out the numbers"
    : turn.thinking
      ? `${model} is thinking it through`
      : turn.quickModel && !turn.draft && !turn.loading
        ? `A quick model (${turn.quickModel}) is looking things up`
        : turn.loading
          ? `Loading ${model} into memory (only after a break; it can take a minute)`
          : turn.draft
            ? `${model} is writing the full answer`
            : `${model} is reading the facts`;
  const thought = turn.thinking?.replace(/\s+/g, " ").trim().slice(-180);
  return (
    <Stack spacing={1.25} sx={{ py: 0.5 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <CircularProgress size={14} />
        <Typography variant="caption" color="text.secondary">
          {status}… {secs > 2 ? `${secs} s` : ""}
        </Typography>
      </Stack>
      {turn.draft ? (
        <Paper
          variant="outlined"
          sx={{ px: 1.5, py: 1.25, borderStyle: "dashed", bgcolor: "transparent" }}
        >
          <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
            Quick take from {turn.quickModel}, while {model} writes the full answer
          </Typography>
          <AnswerText text={turn.draft} facts={facts} />
        </Paper>
      ) : found.length > 0 ? (
        <Box>
          <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
            Found so far
          </Typography>
          {found.map((f) => (
            <Typography key={f.id} variant="body2" sx={{ mb: 0.25 }}>
              <Box component="span" sx={{ color: "text.secondary" }}>
                {f.label}:
              </Box>{" "}
              {f.value}
            </Typography>
          ))}
        </Box>
      ) : null}
      {thought && (
        <Typography
          variant="caption"
          color="text.disabled"
          sx={{
            fontStyle: "italic",
            display: "block",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          …{thought}
        </Typography>
      )}
    </Stack>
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

function TurnView({
  turn,
  charts,
  onEdit,
  onRetry,
}: {
  turn: Turn;
  charts: ReadonlyMap<string, ChartDataset>;
  onEdit?: () => void;
  onRetry?: () => void;
}) {
  const facts = turn.sheet?.facts ?? [];
  const odd = turn.done && !turn.error ? unsupportedNumbers(turn.answer, facts, turn.question) : [];
  const badCites = turn.done
    ? citedFacts(turn.answer).filter((id) => !facts.some((f) => f.id === id))
    : [];
  return (
    <Stack spacing={1}>
      <Box sx={{ alignSelf: "flex-end", maxWidth: "85%" }}>
        <Paper variant="outlined" sx={{ px: 1.5, py: 1, bgcolor: "action.hover" }}>
          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
            {turn.question}
          </Typography>
          {!!turn.attachments?.length && (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1 }}>
              {turn.attachments.map((file, i) => (
                <AttachmentPreview key={i} file={file} />
              ))}
            </Stack>
          )}
        </Paper>
        <Stack direction="row" sx={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
          <CopyButton text={turn.question} label="Copy question" />
          {onEdit && (
            <Button size="small" onClick={onEdit}>
              Edit & resend
            </Button>
          )}
        </Stack>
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
          <Working turn={turn} />
        ) : turn.draft ? (
          // The full answer never came: keep the quick take, labeled as such.
          <Paper variant="outlined" sx={{ px: 1.5, py: 1.25, borderStyle: "dashed", mb: 1 }}>
            <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
              Quick take from {turn.quickModel}
            </Typography>
            <AnswerText text={turn.draft} facts={facts} />
          </Paper>
        ) : null}
        {turn.error && <Alert severity="warning">{turn.error}</Alert>}
        {(odd.length > 0 || badCites.length > 0) && (
          <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
            Double-check this answer:{" "}
            {odd.length > 0 &&
              `it mentions ${odd.join(", ")}, which ${odd.length > 1 ? "aren't" : "isn't"} in the data it was given. `}
            {badCites.length > 0 && `It cites ${badCites.join(", ")}, which don't exist.`} Local
            models sometimes make numbers up; the facts behind the answer (link below) are the real
            ones.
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
              : ""}{" "}
            <FactsLink turn={turn} />
          </Typography>
        )}
        {turn.done && (
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", mt: 0.5 }}>
            {!!turn.answer && <CopyButton text={turn.answer} label="Copy answer" />}
            {onRetry && (
              <Button size="small" onClick={onRetry}>
                {turn.error ? "Retry" : "Ask again"}
              </Button>
            )}
          </Stack>
        )}
        {turn.done && turn.notice && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            {turn.notice}
          </Typography>
        )}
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
  pageContext,
  localOnly = false,
  shelf = false,
  draftRequest,
}: {
  context: AssistantContext;
  pageContext?: () => { path: string; title: string; content: string };
  localOnly?: boolean;
  shelf?: boolean;
  draftRequest?: { id: number; text: string };
  suggestions: string[];
  placeholder?: string;
  /** A saved conversation to carry on. */
  conversation?: Conversation | null;
  /** Called with the saved conversation's id once the first answer starts. */
  onSaved?: (id: string) => void;
  /** Called after each answer is finished (and saved). */
  onAnswered?: () => void;
}) {
  const { status: availableStatus, reload } = useAiStatus();
  const status =
    availableStatus && localOnly ? { ...availableStatus, cloud: null } : availableStatus;
  const [turns, setTurns] = useState<Turn[]>(() => (conversation ? savedTurns(conversation) : []));
  const [conversationId, setConversationId] = useState<string | null>(conversation?.id ?? null);
  const savedCount = conversation?.turns.length ?? 0;
  const [input, setInput] = useState("");
  useEffect(() => {
    if (draftRequest) setInput(draftRequest.text);
  }, [draftRequest]);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [readingFiles, setReadingFiles] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (shelf && follow.current && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [turns, shelf]);
  const transcript = turns
    .map(
      (t) =>
        `## You\n\n${t.question}${t.attachments?.length ? `\n\nAttachments: ${t.attachments.map((a) => a.name).join(", ")}` : ""}\n\n## Strategy Lab\n\n${t.answer}${t.error ? `\n\n${t.error}` : ""}\n\n${t.sheet?.facts.map((f) => `[${f.id}] ${f.label}: ${f.value}${f.href ? ` (${f.href})` : ""}`).join("\n") ?? ""}`,
    )
    .join("\n\n---\n\n");
  const sending = useRef(false);
  const busy = turns.some((t) => !t.done);
  // Every chart in the conversation, so a follow-up can show an earlier one again.
  const charts = useMemo(
    () => new Map(turns.flatMap((t) => t.datasets.map((d) => [d.id, d] as const))),
    [turns],
  );
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  // Start loading the local model as soon as the box appears (and again when
  // you start typing after a long pause), so the first answer doesn't wait.
  const warmedAt = useRef(0);
  const warm = () => {
    if (Date.now() - warmedAt.current < 5 * 60_000) return;
    warmedAt.current = Date.now();
    void fetch("/api/assistant/warm", { method: "POST" }).catch(() => {});
  };
  const ready = !!status?.available && !status.cloud;
  useEffect(() => {
    if (ready) warm();
  }, [ready]);

  const update = (i: number, patch: Partial<Turn> | ((t: Turn) => Partial<Turn>)) =>
    setTurns((ts) =>
      ts.map((t, k) =>
        k === i ? { ...t, ...(typeof patch === "function" ? patch(t) : patch) } : t,
      ),
    );

  async function ask(question: string, files = attachments) {
    const q = question.trim() || (files.length ? "Help me understand these attachments." : "");
    if (!q || busy || readingFiles || sending.current) return;
    sending.current = true;
    setInput("");
    setAttachments([]);
    follow.current = true;
    // Keep recent images available for follow-up questions while this session is open.
    const previousImages = turns
      .flatMap((t) => t.attachments ?? [])
      .filter(
        (a) => a.kind === "image" && !files.some((f) => f.kind === "image" && f.data === a.data),
      );
    const requestFiles = [
      ...files,
      ...(files.length < 4 ? previousImages.slice(-(4 - files.length)) : []),
    ];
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
      {
        question: q,
        attachments: files,
        answer: "",
        sheet: null,
        steps: [],
        datasets: [],
        next: [],
        done: false,
        startedAt: Date.now(),
      },
    ]);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/assistant/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          context,
          ...(pageContext ? { pageContext: pageContext() } : {}),
          localOnly,
          attachments: requestFiles,
          question: q,
          history: history.slice(-8).map((t) => ({ ...t, content: t.content.slice(0, 6000) })),
          priorFacts,
          chartCount,
          ...(conversationId ? { conversationId } : {}),
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const problem = await res.json().catch(() => null);
        update(index, {
          error: problem?.error ?? `The app couldn't answer (${res.status}).`,
          done: true,
        });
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
            baseFacts: e.sheet.facts.length,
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
        else if (e.type === "phase")
          update(index, e.phase === "quick" ? { quickModel: e.model } : { loading: true });
        else if (e.type === "thinking")
          update(index, (t) => ({ thinking: ((t.thinking ?? "") + e.text).slice(-600) }));
        else if (e.type === "draft")
          update(index, (t) => ({ draft: e.reset ? "" : (t.draft ?? "") + e.text }));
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
    } finally {
      sending.current = false;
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
    <Stack spacing={2} data-assistant-exclude sx={shelf ? { flex: 1, minHeight: 0 } : undefined}>
      {turns.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ px: shelf ? 2 : 0, flexWrap: "wrap" }}>
          <CopyButton text={transcript} label="Copy conversation" />
          <Button size="small" onClick={() => exportChat(transcript)}>
            Export Markdown
          </Button>
        </Stack>
      )}
      <Box
        ref={scroll}
        onScroll={() => {
          const el = scroll.current;
          if (el) follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        sx={shelf ? { flex: 1, overflowY: "auto", minHeight: 0, px: 2.5 } : undefined}
      >
        <Stack spacing={2} role="log" aria-label="Chat messages" aria-busy={busy}>
          {turns.map((t, i) => (
            <TurnView
              key={i}
              turn={t}
              charts={charts}
              onEdit={
                busy
                  ? undefined
                  : () => {
                      setInput(t.question);
                      setAttachments(t.attachments ?? []);
                    }
              }
              onRetry={
                busy || readingFiles ? undefined : () => void ask(t.question, t.attachments ?? [])
              }
            />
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
                <Chip
                  key={s}
                  label={s}
                  disabled={readingFiles}
                  onClick={() => void ask(s)}
                  variant="outlined"
                  clickable
                />
              ))}
            </Stack>
          )}
        </Stack>
      </Box>
      <Box
        sx={
          shelf ? { px: 2, pb: 2, flexShrink: 0, maxHeight: "50dvh", overflowY: "auto" } : undefined
        }
      >
        <ChatComposer
          input={input}
          setInput={setInput}
          files={attachments}
          setFiles={setAttachments}
          attachmentsEnabled={localOnly}
          onReadingChange={setReadingFiles}
          busy={busy}
          onSend={() => void ask(input)}
          onStop={() => abort.current?.abort()}
          onFocus={() => {
            if (ready) warm();
          }}
          placeholder={placeholder}
        />
        <Typography variant="caption" color="text.secondary">
          {status.cloud ? (
            <>
              Using {status.cloud.label} in the cloud (paid: $
              {status.cloud.spent.toFixed(
                status.cloud.spent > 0 && status.cloud.spent < 0.1 ? 3 : 2,
              )}{" "}
              of ${status.cloud.monthlyCap.toFixed(2)} used this month; change it in Settings &gt;
              Ask AI).
            </>
          ) : (
            <>Using {status.model} on your Mac.</>
          )}{" "}
          It looks things up in this app&apos;s own data (prices, everything you own including
          retirement accounts and stock awards, backtests, Congress trades, stored news and
          filings), never the internet, and cites every number with a link to where it came from.
        </Typography>
      </Box>
    </Stack>
  );
}
