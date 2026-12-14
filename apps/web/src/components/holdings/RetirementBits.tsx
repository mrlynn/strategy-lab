"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import { useTheme } from "@mui/material/styles";
import { LineChart } from "@mui/x-charts/LineChart";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  deleteRetirementAccountAction,
  deleteRetirementStatementAction,
  renameRetirementAccountAction,
} from "@/app/holdings/retirement-actions";
import { ChartSignature } from "@/components/brand/ChartSignature";

const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const fmtDay = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const dollars = (v: number | null) =>
  v == null ? "" : `$${Math.round(v).toLocaleString("en-US")}`;

/** Value at each statement date, one line per account (and the total when there are several). */
export function RetirementHistoryChart({
  points,
  series,
  height = 260,
}: {
  points: { date: string; values: Record<string, number | null> }[];
  series: { id: string; label: string; contributions?: number | null }[];
  height?: number;
}) {
  const theme = useTheme();
  const x = useMemo(() => points.map((p) => toDate(p.date)), [points]);
  const colors = [
    theme.palette.primary.main,
    theme.palette.success.main,
    theme.palette.warning.main,
    theme.palette.info.main,
    theme.palette.secondary.main,
  ];
  if (points.length < 2)
    return (
      <Typography variant="body2" color="text.secondary">
        The chart appears once there are two statements. Add an older or newer one to see the value
        change over time.
      </Typography>
    );
  return (
    <Box>
      <LineChart
        height={height}
        margin={{ right: 48 }}
        skipAnimation
        xAxis={[
          {
            scaleType: "time",
            data: x,
            // One tick per statement date, so months don't repeat.
            tickInterval: x.length <= 8 ? x : "auto",
            valueFormatter: (d: Date) => fmtDay(d),
          },
        ]}
        yAxis={[{ valueFormatter: (v: number) => dollars(v), width: 80 }]}
        series={[
          ...series.map((s, i) => ({
            id: s.id,
            label: s.label,
            data: points.map((p) => p.values[s.id] ?? null),
            connectNulls: true,
            showMark: true,
            color: colors[i % colors.length],
            valueFormatter: dollars,
          })),
          ...series
            .filter((s) => s.contributions != null && series.length === 1)
            .map((s) => ({
              id: `${s.id}-in`,
              label: "Money put in",
              data: points.map(() => s.contributions!),
              showMark: false,
              color: theme.palette.text.disabled,
              valueFormatter: dollars,
            })),
        ]}
      >
        <ChartSignature />
      </LineChart>
    </Box>
  );
}

export function DeleteStatementButton({ id, date }: { id: string; date: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Tooltip title={`Delete the ${date} statement`}>
      <IconButton
        size="small"
        aria-label={`Delete the ${date} statement`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            await deleteRetirementStatementAction(id);
            router.refresh();
          })
        }
      >
        <DeleteOutline fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}

/** Rename or remove a whole account. */
export function AccountActions({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<"rename" | "delete" | null>(null);
  const [value, setValue] = useState(name);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      setOpen(null);
      router.refresh();
    });
  return (
    <Box sx={{ display: "flex", gap: 0.5 }}>
      <Button size="small" color="inherit" onClick={() => setOpen("rename")}>
        Rename
      </Button>
      <Button size="small" color="error" onClick={() => setOpen("delete")}>
        Remove
      </Button>
      <Dialog open={open === "rename"} onClose={() => setOpen(null)} fullWidth maxWidth="xs">
        <DialogTitle>Rename account</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            sx={{ mt: 1 }}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setOpen(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={pending}
            onClick={() => run(() => renameRetirementAccountAction(id, value))}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={open === "delete"} onClose={() => setOpen(null)}>
        <DialogTitle>Remove {name}?</DialogTitle>
        <DialogContent>
          <Typography>
            This deletes the account and every statement saved for it from the lab&apos;s database.
            Nothing changes with the company that holds it. You can add it again any time.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(null)}>Keep it</Button>
          <Button
            color="error"
            disabled={pending}
            onClick={() => run(() => deleteRetirementAccountAction(id))}
          >
            Remove it
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
