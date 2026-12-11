"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { runIdea } from "@/app/assistant/actions";
import type { IdeaPreview } from "@/app/api/assistant/idea/route";
import type { Idea } from "@strategy-lab/shared";
import { TextLink } from "@/components/links";
import type { JobView } from "@/lib/jobs";
import { AssistantSetup, useAiStatus } from "./AssistantSetup";
import { IdeaCheckPanel } from "./IdeaCheckPanel";

const EXAMPLES = [
  "Buy when it drops 10% in a week, sell after a month",
  "Buy on a golden cross, sell on a death cross",
  "Buy when RSI is under 30 and it's above its 200-day average, sell when RSI goes over 60",
  "Buy new 3-month highs, with a 10% trailing stop",
];

/**
 * A hunch in plain words → rules the backtester can run → an honest test on
 * past prices, with an earlier and a later stretch and a buy-and-hold comparison.
 */
export function HunchTester({
  symbols = [],
  initialIdea = null,
}: {
  symbols?: string[];
  /** An idea already written (from a chat answer): test it straight away. */
  initialIdea?: Idea | null;
}) {
  const router = useRouter();
  const { status, reload } = useAiStatus();
  const [hunch, setHunch] = useState("");
  const [writing, setWriting] = useState(false);
  const [preview, setPreview] = useState<IdeaPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobView | null>(null);
  /** The idea being tested and checked right now. */
  const [testing, setTesting] = useState<Idea | null>(initialIdea);

  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/jobs/${jobId}`, { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { job: JobView };
      setJob(body.job);
      if (body.job.status === "failed") {
        setError(body.job.error ?? "The backtest failed.");
        setJobId(null);
      }
      if (body.job.status === "complete" && body.job.runId) {
        setJobId(null);
        router.push(`/runs/${body.job.runId}`);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [jobId, router]);

  async function write(text: string) {
    const h = text.trim();
    if (h.length < 3) return;
    setHunch(h);
    setWriting(true);
    setError(null);
    setPreview(null);
    setTesting(null);
    try {
      const res = await fetch("/api/assistant/idea", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hunch: h, symbols }),
      });
      const body = (await res.json()) as IdeaPreview | { error: string };
      if ("error" in body) setError(body.error);
      else setPreview(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(false);
    }
  }

  if (!status)
    return (
      <Typography variant="body2" color="text.secondary">
        Checking for the local model…
      </Typography>
    );
  if (!status.available && !initialIdea) return <AssistantSetup status={status} onRetry={reload} />;

  const running = pending || jobId !== null;
  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          void write(hunch);
        }}
      >
        <TextField
          fullWidth
          size="small"
          value={hunch}
          onChange={(e) => setHunch(e.target.value)}
          placeholder={
            symbols.length
              ? `e.g. "buy ${symbols[0]} when it drops 10% in a week, sell a month later"`
              : `e.g. "buy QQQ on a golden cross, sell on a death cross"`
          }
          disabled={writing || running}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={writing || running || hunch.trim().length < 3}
          sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          {writing ? "Writing…" : "Write the rules"}
        </Button>
      </Stack>
      {!preview && !writing && !testing && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
          {EXAMPLES.map((ex) => (
            <Chip
              key={ex}
              label={symbols.length ? `${ex} (${symbols[0]})` : ex}
              variant="outlined"
              clickable
              onClick={() => void write(symbols.length ? `${ex}. Ticker: ${symbols[0]}` : ex)}
            />
          ))}
        </Stack>
      )}
      {writing && (
        <Box>
          <Typography variant="caption" color="text.secondary">
            {status.model} is turning your words into rules…
          </Typography>
          <LinearProgress sx={{ mt: 0.5 }} />
        </Box>
      )}
      {error && <Alert severity="warning">{error}</Alert>}
      {preview && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {preview.idea.name}
            </Typography>
            {preview.idea.summary && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {preview.idea.summary}
              </Typography>
            )}
            <Typography variant="overline" sx={{ display: "block", mt: 1 }}>
              The exact rules the test will use
            </Typography>
            <Box component="ul" sx={{ mt: 0, pl: 2.5 }}>
              {preview.rules.map((r, i) => (
                <li key={i}>
                  <Typography variant="body2">{r}</Typography>
                </li>
              ))}
              {preview.notes.map((n, i) => (
                <li key={`n${i}`}>
                  <Typography variant="body2">{n}</Typography>
                </li>
              ))}
            </Box>
            {preview.idea.assumptions.length > 0 && (
              <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Where it had to guess
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                  {preview.idea.assumptions.map((a, i) => (
                    <li key={i}>
                      <Typography variant="body2">{a}</Typography>
                    </li>
                  ))}
                </Box>
                <Typography variant="caption">
                  Read the rules above: if they aren&apos;t what you meant, reword the hunch and
                  write them again.
                </Typography>
              </Alert>
            )}
            {preview.missing.length > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                No stored prices yet for{" "}
                {preview.missing.map((s, i) => (
                  <span key={s}>
                    {i > 0 && ", "}
                    <TextLink href={`/stocks/${encodeURIComponent(s)}`}>{s}</TextLink>
                  </span>
                ))}
                . Open {preview.missing.length > 1 ? "each page" : "its page"} once to download the
                prices, then come back.
              </Alert>
            )}
            {testing !== preview.idea && (
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Button
                  variant="contained"
                  disabled={preview.missing.length > 0}
                  onClick={() => setTesting(preview.idea)}
                >
                  Test it and check for overfitting
                </Button>
                <Typography variant="caption" color="text.secondary">
                  Runs it on years of past prices with trading costs, then tries nearby settings and
                  other tickers to see if the result is real. Nothing is saved yet.
                </Typography>
              </Stack>
            )}
          </CardContent>
        </Card>
      )}
      {testing && (testing === preview?.idea || testing === initialIdea) && (
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              {!preview && (
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {testing.name}
                </Typography>
              )}
              <IdeaCheckPanel idea={testing} />
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Button
                  variant="outlined"
                  disabled={running}
                  onClick={() =>
                    startTransition(async () => {
                      setError(null);
                      setJob(null);
                      const r = await runIdea(testing);
                      if (!r.ok) setError(r.error);
                      else setJobId(r.jobId);
                    })
                  }
                >
                  {running ? "Saving and testing…" : "Save it as a strategy"}
                </Button>
                <Typography variant="caption" color="text.secondary">
                  Saves the rules (you can edit them in Strategies) and runs the full backtest, with
                  every trade listed. From there you can paper-trade it in a play-money pot.
                </Typography>
              </Stack>
              {jobId && (
                <Box>
                  <LinearProgress variant="determinate" value={job?.percent ?? 0} />
                  <Typography variant="caption" color="text.secondary">
                    {job?.message ?? "Waiting for the worker (is npm run dev running?)"}
                  </Typography>
                </Box>
              )}
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
