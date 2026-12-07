"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip, { type ChipProps } from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState, useTransition } from "react";
import type { JobView } from "@/lib/jobs";
import { MONO_FONT } from "@/fonts";
import { queueTestJob } from "./actions";

const STATUS_COLOR: Record<JobView["status"], ChipProps["color"]> = {
  queued: "default",
  running: "primary",
  complete: "success",
  failed: "error",
};

export function JobMonitor({ initialJobs }: { initialJobs: JobView[] }) {
  const [jobs, setJobs] = useState(initialJobs);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const active = jobs.some((j) => j.status === "queued" || j.status === "running");

  const refresh = useCallback(async () => {
    const res = await fetch("/api/jobs", { cache: "no-store" });
    if (!res.ok) throw new Error(`Refresh failed (${res.status})`);
    const body = (await res.json()) as { jobs: JobView[] };
    setJobs(body.jobs);
  }, []);

  // Poll once a second while anything is queued or running.
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      refresh().catch((e: unknown) => setError(String(e)));
    }, 1000);
    return () => clearInterval(timer);
  }, [active, refresh]);

  const onQueue = () =>
    startTransition(async () => {
      try {
        setError(null);
        await queueTestJob();
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    });

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Button variant="contained" onClick={onQueue} disabled={pending}>
          Queue test job
        </Button>
        <Typography variant="body2" color="text.secondary">
          Runs a 5-second echo job on the worker and reports progress here.
        </Typography>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Job</TableCell>
            <TableCell>Type</TableCell>
            <TableCell>Status</TableCell>
            <TableCell sx={{ width: "35%" }}>Progress</TableCell>
            <TableCell align="right">Attempts</TableCell>
            <TableCell>Created</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {jobs.length === 0 && (
            <TableRow>
              <TableCell colSpan={6}>
                <Typography variant="body2" color="text.secondary">
                  No jobs yet.
                </Typography>
              </TableCell>
            </TableRow>
          )}
          {jobs.map((job) => (
            <TableRow key={job.id}>
              <TableCell sx={{ fontFamily: MONO_FONT }}>{job.id.slice(-8)}</TableCell>
              <TableCell>{job.type}</TableCell>
              <TableCell>
                <Chip size="small" label={job.status} color={STATUS_COLOR[job.status]} />
              </TableCell>
              <TableCell>
                <LinearProgress
                  variant="determinate"
                  value={job.percent}
                  color={job.status === "failed" ? "error" : "primary"}
                />
                <Typography variant="caption" color="text.secondary">
                  {job.error ?? job.message ?? ""}
                </Typography>
              </TableCell>
              <TableCell align="right">{job.attempts}</TableCell>
              <TableCell>{new Date(job.createdAt).toLocaleTimeString()}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  );
}
