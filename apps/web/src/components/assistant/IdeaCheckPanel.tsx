"use client";

import CheckCircle from "@mui/icons-material/CheckCircleRounded";
import ErrorIcon from "@mui/icons-material/ErrorRounded";
import Remove from "@mui/icons-material/RemoveCircleOutlineRounded";
import Warning from "@mui/icons-material/WarningAmberRounded";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import ExpandMore from "@mui/icons-material/ExpandMoreRounded";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import {
  unsupportedNumbers,
  type ChartDataset,
  type Fact,
  type Idea,
  type RunMetrics,
} from "@strategy-lab/shared";
import { useEffect, useRef, useState } from "react";
import type { IdeaCheckEvent } from "@/app/api/assistant/idea/check/route";
import { Term } from "@/components/Term";
import { TextLink, TickerLink } from "@/components/links";
import { pct, signedPct } from "@/lib/format";
import type { IdeaCheck } from "@/lib/idea-check";
import { AnswerChart } from "./AnswerChart";
import { AnswerText } from "./AnswerText";

const RISK = {
  low: { severity: "success", title: "Low overfitting risk" },
  medium: { severity: "warning", title: "Some overfitting risk" },
  high: { severity: "error", title: "High overfitting risk" },
} as const;

const STATUS = {
  pass: { icon: <CheckCircle color="success" fontSize="small" />, label: "Passed" },
  warn: { icon: <Warning color="warning" fontSize="small" />, label: "Watch" },
  fail: { icon: <ErrorIcon color="error" fontSize="small" />, label: "Failed" },
  skip: { icon: <Remove color="disabled" fontSize="small" />, label: "Not checked" },
} as const;

function Row({ label, m }: { label: React.ReactNode; m: RunMetrics | null }) {
  return (
    <TableRow>
      <TableCell>{label}</TableCell>
      <TableCell align="right">{m ? signedPct(m.cagr) : "—"}</TableCell>
      <TableCell align="right">{m ? signedPct(m.totalReturn) : "—"}</TableCell>
      <TableCell align="right">{m ? pct(m.maxDrawdown) : "—"}</TableCell>
      <TableCell align="right">{m?.sharpe != null ? m.sharpe.toFixed(2) : "—"}</TableCell>
      <TableCell align="right">{m && m.tradeCount ? m.tradeCount : "—"}</TableCell>
    </TableRow>
  );
}

function yearsChart(c: IdeaCheck): ChartDataset {
  return {
    id: "D2",
    kind: "bars",
    title: "Year by year: the rules against just holding",
    note: "A real pattern usually wins in many years, not just one.",
    unit: "percent",
    categories: c.years.map((y) => y.year),
    series: [
      { label: "The rules", values: c.years.map((y) => y.strategy) },
      { label: `Just holding ${c.benchmark}`, values: c.years.map((y) => y.holding) },
    ],
  };
}

/**
 * Tests an idea right away and shows whether the result is likely to last:
 * the earlier and later years side by side, the overfitting checks, and the
 * local AI's plain-words reading of them.
 */
export function IdeaCheckPanel({
  idea,
  onCheck,
}: {
  idea: Idea;
  onCheck?: (c: IdeaCheck) => void;
}) {
  const [check, setCheck] = useState<IdeaCheck | null>(null);
  const [facts, setFacts] = useState<Fact[]>([]);
  const [problem, setProblem] = useState<{ error: string; missing?: string[] } | null>(null);
  const [text, setText] = useState("");
  const [model, setModel] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const report = useRef(onCheck);
  report.current = onCheck;

  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/assistant/idea/check", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ idea }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          setProblem({ error: `The test didn't run (${res.status}).` });
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { done: end, value } = await reader.read();
          if (end) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const lineText = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            if (!lineText.trim()) continue;
            const e = JSON.parse(lineText) as IdeaCheckEvent;
            if (e.type === "check") {
              setCheck(e.check);
              setFacts(e.facts);
              report.current?.(e.check);
            } else if (e.type === "problem") setProblem({ error: e.error, missing: e.missing });
            else if (e.type === "model") setModel(e.model);
            else if (e.type === "text") setText((t) => t + e.text);
            else if (e.type === "error") setAiError(e.message);
          }
        }
      } catch (err) {
        if (!ctrl.signal.aborted)
          setProblem({ error: err instanceof Error ? err.message : String(err) });
      } finally {
        if (!ctrl.signal.aborted) setDone(true);
      }
    })();
    return () => ctrl.abort();
  }, [idea]);

  if (problem)
    return (
      <Alert severity="warning">
        {problem.error}
        {problem.missing?.length ? (
          <>
            {" "}
            Open:{" "}
            {problem.missing.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                <TextLink href={`/stocks/${encodeURIComponent(s)}`}>{s}</TextLink>
              </span>
            ))}
          </>
        ) : null}
      </Alert>
    );
  if (!check)
    return (
      <Box>
        <Typography variant="caption" color="text.secondary">
          Testing the rules on every stored day, then trying nearby settings and other tickers…
        </Typography>
        <LinearProgress sx={{ mt: 0.5 }} />
      </Box>
    );

  const risk = RISK[check.report.risk];
  const odd = done ? unsupportedNumbers(text, facts, "") : [];
  const ok = (cagr: number | null, hold: number | null) =>
    cagr != null && hold != null ? (cagr >= hold ? "beat holding" : "trailed holding") : "";
  return (
    <Stack spacing={2.5}>
      <Alert severity={risk.severity} variant="outlined">
        <AlertTitle sx={{ fontWeight: 700 }}>
          <Term k="overfitting">{risk.title}</Term>
        </AlertTitle>
        {check.report.headline}
        <Typography variant="body2" sx={{ mt: 1 }}>
          <strong>Against just holding {check.benchmark}:</strong> {check.verdict.headline}
        </Typography>
      </Alert>

      <Paper variant="outlined" sx={{ overflowX: "auto" }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>
                {check.range.start} to {check.range.end}
              </TableCell>
              <TableCell align="right">
                <Term k="cagr">Per year</Term>
              </TableCell>
              <TableCell align="right">In total</TableCell>
              <TableCell align="right">
                <Term k="maxDrawdown">Worst drop</Term>
              </TableCell>
              <TableCell align="right">
                <Term k="sharpe">Sharpe</Term>
              </TableCell>
              <TableCell align="right">Trades</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <Row
              label={
                <>
                  The rules, <Term k="inSample">earlier years</Term>
                </>
              }
              m={check.metrics.inSample}
            />
            <Row
              label={
                <strong>
                  The rules, <Term k="outOfSample">later years</Term> (from {check.outOfSampleStart}
                  )
                </strong>
              }
              m={check.metrics.outOfSample}
            />
            <Row
              label={`Just holding ${check.benchmark}, later years`}
              m={check.holding.outOfSample}
            />
            <Row label="The rules, whole period" m={check.metrics.full} />
            <Row label={`Just holding ${check.benchmark}, whole period`} m={check.holding.full} />
          </TableBody>
        </Table>
      </Paper>

      <AnswerChart d={check.chart} />

      <Box>
        <Typography variant="overline">Is it overfit? Five checks</Typography>
        <Stack spacing={1} sx={{ mt: 0.5 }}>
          {check.report.checks.map((c) => (
            <Stack key={c.key} direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
              <Box sx={{ pt: 0.25 }}>{STATUS[c.status].icon}</Box>
              <Box>
                <Typography variant="body2" component="div" sx={{ fontWeight: 600 }}>
                  {c.title}{" "}
                  <Chip
                    size="small"
                    label={STATUS[c.status].label}
                    variant="outlined"
                    sx={{ height: 18, fontSize: 11, ml: 0.5 }}
                  />
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {c.text}
                </Typography>
              </Box>
            </Stack>
          ))}
        </Stack>
      </Box>

      <Box>
        <Typography variant="overline">
          What the local AI makes of it{model ? ` (${model}, on this computer)` : ""}
        </Typography>
        {text ? (
          <>
            <AnswerText text={text} facts={facts} />
            {odd.length > 0 && (
              <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
                The AI wrote {odd.join(", ")}, which isn&apos;t in the test results. Trust the
                checks above over that part.
              </Alert>
            )}
          </>
        ) : done ? (
          <Typography variant="body2" color="text.secondary">
            {aiError ??
              "No local model is running, so there's no written explanation. The checks above are the app's own and don't need it."}
          </Typography>
        ) : (
          <LinearProgress sx={{ mt: 0.5 }} />
        )}
      </Box>

      <Accordion variant="outlined" disableGutters>
        <AccordionSummary expandIcon={<ExpandMore />}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            The details: year by year, nearby settings, other tickers and the JSON rules
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Stack spacing={2}>
            {check.years.length > 1 && <AnswerChart d={yearsChart(check)} />}
            {check.nudges.length > 0 && (
              <Box>
                <Typography variant="subtitle2">
                  Nearby settings (one number moved at a time)
                </Typography>
                <Table size="small">
                  <TableBody>
                    {check.nudges.map((n) => (
                      <TableRow key={n.label}>
                        <TableCell>{n.label}</TableCell>
                        <TableCell align="right">{signedPct(n.cagr)} a year</TableCell>
                        <TableCell align="right">
                          {n.worked ? "still worked" : "didn't work"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
            {check.others.length > 0 && (
              <Box>
                <Typography variant="subtitle2">The same rules on other tickers</Typography>
                <Table size="small">
                  <TableBody>
                    {check.others.map((o) => (
                      <TableRow key={o.symbol}>
                        <TableCell>
                          <TickerLink symbol={o.symbol} />
                        </TableCell>
                        <TableCell align="right">{signedPct(o.cagr)} a year</TableCell>
                        <TableCell align="right">
                          {ok(o.cagr, o.holdingCagr)} ({signedPct(o.holdingCagr)})
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
            <Box>
              <Typography variant="subtitle2">
                The exact strategy the backtester ran (JSON rule format)
              </Typography>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 1.5,
                  borderRadius: 1,
                  bgcolor: "action.hover",
                  fontSize: 12,
                  maxHeight: 320,
                  overflow: "auto",
                }}
              >
                {JSON.stringify(check.spec, null, 2)}
              </Box>
            </Box>
          </Stack>
        </AccordionDetails>
      </Accordion>
    </Stack>
  );
}
