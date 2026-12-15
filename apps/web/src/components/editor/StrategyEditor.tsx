"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import { JobProgress } from "@/components/brand/JobProgress";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { canonicalJson, describeStrategy, validateStrategy } from "@strategy-lab/engine";
import type { StrategySpec } from "@strategy-lab/shared";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { saveAndRunBacktest, saveStrategy } from "@/app/strategies/actions";
import { Term } from "@/components/Term";
import { MONO_FONT } from "@/fonts";
import { day } from "@/lib/format";
import type { JobView } from "@/lib/jobs";
import { RuleBuilder, type MyStockOption } from "./RuleBuilder";
import { ShareStrategy } from "./ShareStrategy";
import { looksLikeSpec } from "./spec-helpers";

export interface EditorProps {
  strategyId?: string;
  name: string;
  description: string;
  spec: StrategySpec;
  /** Canonical JSON of the latest saved version, to show "unsaved changes". */
  savedCanonical?: string;
  latestVersion?: number;
  /** Shown above the editor when starting from an example. */
  intro?: { idea: string; watchFor: string; terms: string[] };
  coverage: { first: string | null; last: string | null };
  /** Downloaded tickers from the My stocks page, offered in the ticker picker. */
  myStocks?: MyStockOption[];
  /** Settings > Testing defaults: share of the days kept back when no test start is picked. */
  testPercent?: number;
}

export function StrategyEditor(props: EditorProps) {
  const router = useRouter();
  const [name, setName] = useState(props.name);
  const [description, setDescription] = useState(props.description);
  const [spec, setSpec] = useState<StrategySpec>(props.spec);
  const [tab, setTab] = useState<"builder" | "json">("builder");
  const [jsonText, setJsonText] = useState(() => JSON.stringify(props.spec, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [job, setJob] = useState<JobView | null>(null);
  const [savedCanonical, setSavedCanonical] = useState(props.savedCanonical);
  const [latestVersion, setLatestVersion] = useState(props.latestVersion);
  const [strategyId, setStrategyId] = useState(props.strategyId);

  const [start, setStart] = useState(props.coverage.first ?? "2016-01-01");
  const [end, setEnd] = useState(props.coverage.last ?? new Date().toISOString().slice(0, 10));
  const [oos, setOos] = useState("");

  const check = useMemo(() => validateStrategy(spec), [spec]);
  const summary = useMemo(() => {
    if (!check.ok) return null;
    try {
      const params = Object.fromEntries(
        Object.entries(spec.parameters ?? {}).map(([k, p]) => [k, p.default]),
      );
      return describeStrategy(spec, params);
    } catch {
      return null;
    }
  }, [spec, check.ok]);
  const dirty = savedCanonical === undefined || canonicalJson(spec) !== savedCanonical;

  const update = (fn: (s: StrategySpec) => StrategySpec) => {
    setSpec((s) => {
      const next = fn(s);
      setJsonText(JSON.stringify(next, null, 2));
      return next;
    });
    setJsonError(null);
  };

  const onJson = (text: string) => {
    setJsonText(text);
    try {
      const v: unknown = JSON.parse(text);
      if (!looksLikeSpec(v)) {
        setJsonError(
          "Valid JSON, but it's missing a part every strategy needs (universe, indicators, rules.entry, rules.exit, sizing, portfolio, costs).",
        );
        return;
      }
      setJsonError(null);
      setSpec(v);
    } catch (e) {
      setJsonError(`Not valid JSON yet: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  // Follow a queued backtest until the worker finishes it.
  useEffect(() => {
    if (!job || job.status === "complete" || job.status === "failed") return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { job: JobView };
      setJob(body.job);
      if (body.job.status === "complete" && body.job.runId) router.push(`/runs/${body.job.runId}`);
    }, 1000);
    return () => clearInterval(timer);
  }, [job, router]);

  const afterSave = (r: { strategyId: string; version: number; created: boolean }) => {
    setSavedCanonical(canonicalJson(spec));
    setLatestVersion(r.version);
    setChangeNote("");
    if (!strategyId) {
      setStrategyId(r.strategyId);
      // Update the address without remounting, so a running backtest keeps reporting here.
      window.history.replaceState(null, "", `/strategies/${r.strategyId}`);
    }
  };

  const onSave = () =>
    startTransition(async () => {
      setMessage(null);
      const r = await saveStrategy({ strategyId, name, description, spec, changeNote });
      if (!r.ok) return setMessage({ kind: "error", text: r.error });
      afterSave(r);
      setMessage({
        kind: "success",
        text: r.created
          ? `Saved as version ${r.version}.`
          : `No rule changes since version ${r.version}; name and description saved.`,
      });
    });

  const onRun = () =>
    startTransition(async () => {
      setMessage(null);
      const r = await saveAndRunBacktest({
        strategyId,
        name,
        description,
        spec,
        changeNote,
        range: { start, end },
        ...(oos ? { outOfSampleStart: oos } : {}),
      });
      if (!r.ok) return setMessage({ kind: "error", text: r.error });
      afterSave(r);
      setJob({
        id: r.jobId,
        type: "backtest",
        status: "queued",
        percent: 0,
        message: "Waiting for the worker",
        attempts: 0,
        error: null,
        createdAt: new Date().toISOString(),
        finishedAt: null,
        runId: null,
      });
    });

  const running = job && (job.status === "queued" || job.status === "running");

  return (
    <Stack spacing={3}>
      {props.intro && (
        <Alert severity="info" variant="outlined">
          <Typography variant="subtitle2">The idea</Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {props.intro.idea}
          </Typography>
          <Typography variant="subtitle2">What to look at in the results</Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {props.intro.watchFor}
          </Typography>
          <Typography variant="body2">
            Words worth knowing:{" "}
            {props.intro.terms.map((t, i) => (
              <span key={t}>
                {i > 0 && ", "}
                <Term k={t} />
              </span>
            ))}
          </Typography>
        </Alert>
      )}

      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          sx={{ flex: 1 }}
        />
        <TextField
          label="Your notes on the idea (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          sx={{ flex: 2 }}
        />
      </Stack>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 7, lg: 8 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
            <Tab value="builder" label="Rule builder" disabled={!!jsonError} />
            <Tab value="json" label="JSON" />
          </Tabs>
          {tab === "builder" && (
            <RuleBuilder spec={spec} update={update} myStocks={props.myStocks ?? []} />
          )}
          {tab === "json" && (
            <Stack spacing={1}>
              <Typography variant="body2" color="text.secondary">
                The exact document the engine runs. Edits here update the builder as soon as they
                parse. The format is described in <code>packages/shared/src/strategy-spec.ts</code>.
              </Typography>
              {jsonError && <Alert severity="warning">{jsonError}</Alert>}
              <TextField
                multiline
                minRows={24}
                value={jsonText}
                onChange={(e) => onJson(e.target.value)}
                slotProps={{
                  htmlInput: { spellCheck: false, style: { fontFamily: MONO_FONT, fontSize: 13 } },
                }}
              />
            </Stack>
          )}
        </Grid>

        <Grid size={{ xs: 12, md: 5, lg: 4 }}>
          <Stack spacing={2} sx={{ position: { md: "sticky" }, top: { md: 64 } }}>
            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  In plain English
                </Typography>
                {summary ? (
                  <Box component="ul" sx={{ pl: 2.5, m: 0 }}>
                    {summary.map((l) => (
                      <Typography key={l} component="li" variant="body2" sx={{ mb: 0.5 }}>
                        {l}
                      </Typography>
                    ))}
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Fix the problems below to see a summary.
                  </Typography>
                )}
              </CardContent>
            </Card>

            {(check.errors.length > 0 || check.warnings.length > 0) && (
              <Card>
                <CardContent>
                  <Typography variant="h2" gutterBottom>
                    {check.errors.length ? "Problems to fix" : "Worth a look"}
                  </Typography>
                  <Stack spacing={1}>
                    {check.errors.map((e) => (
                      <Alert key={`e${e.path}${e.message}`} severity="error">
                        {e.message}
                        <Typography
                          variant="caption"
                          component="div"
                          sx={{ fontFamily: MONO_FONT, opacity: 0.7 }}
                        >
                          {e.path}
                        </Typography>
                      </Alert>
                    ))}
                    {check.warnings.map((e) => (
                      <Alert key={`w${e.path}${e.message}`} severity="warning">
                        {e.message}
                      </Alert>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
                  <Typography variant="h2">Run a backtest</Typography>
                  <Box sx={{ flexGrow: 1 }} />
                  {latestVersion !== undefined && (
                    <Chip
                      size="small"
                      label={
                        dirty ? `v${latestVersion} + unsaved changes` : `v${latestVersion} saved`
                      }
                    />
                  )}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Replays the rules over past prices. Every run saves the rules as a numbered
                  version first, so each result always points at exactly what ran.
                  {props.coverage.first &&
                    ` Prices are stored from ${day(props.coverage.first)} to ${day(props.coverage.last)}.`}
                </Typography>
                <Stack direction="row" spacing={1.5} sx={{ mb: 1.5 }}>
                  <TextField
                    size="small"
                    type="date"
                    label="From"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    size="small"
                    type="date"
                    label="To"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ flex: 1 }}
                  />
                </Stack>
                <TextField
                  size="small"
                  type="date"
                  fullWidth
                  label="Test period starts (optional)"
                  value={oos}
                  onChange={(e) => setOos(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  helperText={
                    <>
                      Blank = the last {props.testPercent ?? 30}% of the days. That part is the{" "}
                      <Term k="outOfSample">test period</Term>; the rest is the{" "}
                      <Term k="inSample">training period</Term>.
                    </>
                  }
                  sx={{ mb: 1.5 }}
                />
                <TextField
                  size="small"
                  fullWidth
                  label="What changed? (optional, saved with the version)"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  sx={{ mb: 2 }}
                />
                <Stack direction="row" spacing={1}>
                  <Button
                    variant="contained"
                    onClick={onRun}
                    disabled={pending || !check.ok || !!running || !!jsonError}
                  >
                    Save and run backtest
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={onSave}
                    disabled={pending || !check.ok || !!jsonError}
                  >
                    Save only
                  </Button>
                  <Box sx={{ flexGrow: 1 }} />
                  <ShareStrategy
                    name={name}
                    notes={description}
                    spec={spec}
                    disabled={!check.ok || !!jsonError}
                  />
                </Stack>
                {message && (
                  <Alert severity={message.kind} sx={{ mt: 2, whiteSpace: "pre-line" }}>
                    {message.text}
                  </Alert>
                )}
                {job && (
                  <Box sx={{ mt: 2 }}>
                    <JobProgress
                      percent={job.status === "queued" ? undefined : job.percent}
                      failed={job.status === "failed"}
                      done={job.status === "complete"}
                      caption={
                        job.status === "queued"
                          ? "Waiting for the worker to pick it up (is `npm run dev` running?)"
                          : job.status === "running"
                            ? `${job.message ?? "Running"} · ${Math.round(job.percent)}%`
                            : job.status === "complete"
                              ? "Done. Opening the results…"
                              : "The backtest stopped."
                      }
                    />
                    {job.status === "failed" && (
                      <Alert severity="error" sx={{ mt: 1 }}>
                        The backtest failed: {job.error}
                      </Alert>
                    )}
                  </Box>
                )}
                {strategyId && (
                  <Typography variant="body2" sx={{ mt: 2 }}>
                    <Link component={NextLink} href={`/runs?strategy=${strategyId}`}>
                      Earlier backtests of this strategy
                    </Link>
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Stack>
        </Grid>
      </Grid>
    </Stack>
  );
}
