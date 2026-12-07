"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { tryRuleOnStock } from "@/app/stocks/actions";
import type { JobView } from "@/lib/jobs";

/** One click: save the rule for this stock, run the backtest, open the result. */
export function TryRuleButton({ ruleId, symbol }: { ruleId: string; symbol: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const running = pending || jobId !== null;
  return (
    <Stack spacing={1}>
      <Button
        variant="contained"
        disabled={running}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            setJob(null);
            const r = await tryRuleOnStock(ruleId, symbol);
            if (!r.ok) setError(r.error);
            else setJobId(r.jobId);
          })
        }
      >
        {running ? "Running…" : "Run it"}
      </Button>
      {jobId && (
        <>
          <LinearProgress variant="determinate" value={job?.percent ?? 0} />
          <Typography variant="caption" color="text.secondary">
            {job?.message ?? "Waiting for the worker"}
          </Typography>
        </>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
