"use client";
/**
 * Choose-your-own-adventure: five quick questions, then a personal plan (install route, lessons,
 * first things to try). Answers live in the URL (?who=…&tech=…), so a plan can be bookmarked or shared.
 */
import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { QUESTIONS, isComplete, makePlan, type Answers, type Ref } from "@/lib/path";

export type RefInfo = Record<string, { title: string; minutes?: number; level?: string }>;

/** **bold**, *italic* and `code` only. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") ? (
          <strong key={i}>{p.slice(2, -2)}</strong>
        ) : p.startsWith("`") ? (
          <code key={i} style={{ fontFamily: "var(--sl-mono)", fontSize: "0.9em" }}>
            {p.slice(1, -1)}
          </code>
        ) : p.startsWith("*") ? (
          <em key={i}>{p.slice(1, -1)}</em>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

const href = (r: Ref) => {
  const [base, slug] = r.split(":");
  return `/${base}/${slug}/`;
};

function readUrl(): Answers {
  const p = new URLSearchParams(window.location.search);
  const a: Answers = {};
  for (const q of QUESTIONS) {
    const v = p.get(q.id);
    if (v && q.choices.some((c) => c.id === v)) a[q.id] = v;
  }
  return a;
}

function writeUrl(a: Answers) {
  const p = new URLSearchParams();
  for (const q of QUESTIONS) if (a[q.id]) p.set(q.id, a[q.id]!);
  const qs = p.toString();
  window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
}

export function PathFinder({ refs }: { refs: RefInfo }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [step, setStep] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const a = readUrl();
    if (Object.keys(a).length) {
      setAnswers(a);
      const firstMissing = QUESTIONS.findIndex((q) => !a[q.id]);
      setStep(firstMissing === -1 ? QUESTIONS.length : firstMissing);
    }
  }, []);

  const done = step >= QUESTIONS.length && isComplete(answers);
  const plan = useMemo(() => (isComplete(answers) ? makePlan(answers) : null), [answers]);

  const choose = (qid: (typeof QUESTIONS)[number]["id"], cid: string) => {
    const next = { ...answers, [qid]: cid };
    setAnswers(next);
    writeUrl(next);
    setStep((s) => s + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!done || !plan) {
    const q = QUESTIONS[Math.min(step, QUESTIONS.length - 1)];
    return (
      <Box sx={{ maxWidth: 760, mx: "auto" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
            Question {step + 1} of {QUESTIONS.length}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={(step / QUESTIONS.length) * 100}
            sx={{ flex: 1, height: 6, borderRadius: 3 }}
            aria-hidden
          />
        </Box>
        <Typography variant="h2" component="h2" sx={{ mt: 3, mb: 1 }}>
          {q.title}
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {q.help}
        </Typography>
        <Box
          role="radiogroup"
          aria-label={q.title}
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: q.choices.length === 3 ? "1fr 1fr 1fr" : "1fr 1fr",
            },
            gap: 1.5,
          }}
        >
          {q.choices.map((c) => {
            const selected = answers[q.id] === c.id;
            return (
              <ButtonBase
                key={c.id}
                role="radio"
                aria-checked={selected}
                onClick={() => choose(q.id, c.id)}
                sx={{
                  display: "block",
                  textAlign: "left",
                  p: 2.25,
                  borderRadius: "14px",
                  border: 1.5,
                  borderColor: selected ? "primary.main" : "divider",
                  bgcolor: "background.paper",
                  transition: "border-color .15s, transform .15s",
                  "&:hover, &.Mui-focusVisible": {
                    borderColor: "primary.main",
                    transform: "translateY(-1px)",
                  },
                }}
              >
                <Typography sx={{ fontWeight: 650, mb: 0.25 }}>{c.label}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {c.hint}
                </Typography>
              </ButtonBase>
            );
          })}
        </Box>
        {step > 0 && (
          <Button onClick={() => setStep((s) => s - 1)} sx={{ mt: 3 }}>
            ← Back
          </Button>
        )}
      </Box>
    );
  }

  const lessonMinutes = plan.learn.reduce((m, r) => m + (refs[r]?.minutes ?? 0), 0);

  return (
    <Box className="plan">
      <Box sx={{ textAlign: "center", maxWidth: 760, mx: "auto", mb: 5 }}>
        <Typography variant="overline" color="primary" component="p">
          Your path
        </Typography>
        <Typography
          variant="h1"
          component="h2"
          sx={{ fontSize: "clamp(2rem, 5vw, 3rem)", mb: 1.5 }}
        >
          {plan.persona}
        </Typography>
        <Typography variant="subtitle1" color="text.secondary">
          {plan.intro}
        </Typography>
        <Box sx={{ display: "flex", gap: 1, justifyContent: "center", flexWrap: "wrap", mt: 2.5 }}>
          <Button
            size="small"
            variant="outlined"
            sx={{ borderRadius: 99 }}
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? "Link copied" : "Copy a link to this path"}
          </Button>
          <Button
            size="small"
            sx={{ borderRadius: 99 }}
            onClick={() => {
              setAnswers({});
              setStep(0);
              writeUrl({});
            }}
          >
            Start over
          </Button>
        </Box>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr" },
          gap: 2.5,
          alignItems: "start",
        }}
      >
        <Paper sx={{ p: 3 }}>
          <Chip
            label={`1 · Get it running · about ${plan.install.minutes} min`}
            color="primary"
            size="small"
            sx={{ mb: 1.5 }}
          />
          <Typography sx={{ mb: 2 }}>
            <Inline text={plan.install.note} />
          </Typography>
          <Box component="ol" sx={{ pl: 2.5, m: 0, "& li": { mb: 0.75 } }}>
            {plan.install.refs.map((r) => (
              <li key={r}>
                <a href={href(r)}>{refs[r]?.title ?? r}</a>
              </li>
            ))}
          </Box>
          {plan.install.osNote && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              {plan.install.osNote}
            </Typography>
          )}
        </Paper>

        <Paper sx={{ p: 3 }}>
          <Chip
            label={`2 · Learn · about ${lessonMinutes} min`}
            color="success"
            size="small"
            sx={{ mb: 1.5 }}
          />
          <Typography sx={{ mb: 2 }}>
            {plan.learn.length} lessons, in this order. Each ends with something to try in the app
            and two questions to check yourself.
          </Typography>
          <Box component="ol" sx={{ pl: 2.5, m: 0, "& li": { mb: 0.75 } }}>
            {plan.learn.map((r) => (
              <li key={r}>
                <a href={href(r)}>{refs[r]?.title ?? r}</a>
                {refs[r]?.minutes ? (
                  <Typography component="span" variant="caption" color="text.secondary">
                    {" "}
                    · {refs[r].minutes} min
                  </Typography>
                ) : null}
              </li>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Want everything? <a href="/learn/">All lessons</a> ·{" "}
            <a href="/learn/glossary/">Glossary</a>
          </Typography>
        </Paper>

        <Paper sx={{ p: 3 }}>
          <Chip
            label="3 · First things to try in the app"
            color="warning"
            size="small"
            sx={{ mb: 1.5 }}
          />
          <Box component="ol" sx={{ pl: 2.5, m: 0, "& li": { mb: 1.25 } }}>
            {plan.firstSteps.map((s) => (
              <li key={s}>
                <Typography variant="body2">
                  <Inline text={s} />
                </Typography>
              </li>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Everything runs on play money. Strategy Lab never places a real trade.
          </Typography>
        </Paper>
      </Box>
    </Box>
  );
}
