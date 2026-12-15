"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import {
  DRAWING_COLORS,
  DRAWING_KINDS,
  describeDrawing,
  fibPrices,
  type ChartDrawing,
} from "@strategy-lab/shared";
import { useState } from "react";
import { Term } from "@/components/Term";
import { day, money } from "@/lib/format";

const TERM_OF = { trend: "trendLine", level: "priceLevel", fib: "fibonacci" } as const;

/** Your drawings on this chart, as chips. Click one to rename, recolor, alert on it or delete it. */
export function DrawingList({
  drawings,
  hidden,
  onToggleHidden,
  onEdit,
  onDelete,
  onClear,
  onAlert,
}: {
  drawings: ChartDrawing[];
  hidden: boolean;
  onToggleHidden: () => void;
  onEdit: (id: string, patch: { label?: string; color?: string; extend?: boolean }) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  /** Make a live price alert at this price. */
  onAlert: (price: number) => Promise<string | null>;
}) {
  const [anchor, setAnchor] = useState<{ el: HTMLElement; id: string } | null>(null);
  const [label, setLabel] = useState("");
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const open = anchor ? drawings.find((d) => d.id === anchor.id) : undefined;

  if (!drawings.length) return null;

  const close = () => {
    if (open && label.trim() !== (open.label ?? "")) onEdit(open.id, { label: label.trim() });
    setAnchor(null);
    setAlertMsg(null);
  };

  return (
    <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", alignItems: "center" }}>
      <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
        Your lines:
      </Typography>
      {drawings.map((d) => (
        <Chip
          key={d.id}
          size="small"
          variant="outlined"
          label={describeDrawing(d)}
          onClick={(e) => {
            setAnchor({ el: e.currentTarget, id: d.id });
            setLabel(d.label ?? "");
            setAlertMsg(null);
          }}
          onDelete={() => onDelete(d.id)}
          icon={
            <Box
              component="span"
              sx={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                bgcolor: d.color,
                ml: "6px !important",
              }}
            />
          }
          sx={{ opacity: hidden ? 0.5 : 1, borderColor: d.color }}
        />
      ))}
      <Button size="small" onClick={onToggleHidden}>
        {hidden ? "Show lines" : "Hide lines"}
      </Button>
      {confirmClear ? (
        <>
          <Button
            size="small"
            color="error"
            onClick={() => {
              setConfirmClear(false);
              onClear();
            }}
          >
            Delete all {drawings.length}
          </Button>
          <Button size="small" onClick={() => setConfirmClear(false)}>
            Keep them
          </Button>
        </>
      ) : (
        <Button size="small" color="inherit" onClick={() => setConfirmClear(true)}>
          Clear all
        </Button>
      )}

      <Popover
        open={!!open}
        anchorEl={anchor?.el}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        {open && (
          <Stack spacing={1.5} sx={{ p: 2, width: 320 }}>
            <Typography variant="subtitle2">
              <Term k={TERM_OF[open.kind]}>{DRAWING_KINDS[open.kind].label}</Term>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {open.kind === "level"
                ? `At ${money(open.points[0]!.price)}, drawn on ${day(open.points[0]!.date)}.`
                : `From ${money(open.points[0]!.price)} on ${day(open.points[0]!.date)} to ${money(
                    open.points[1]!.price,
                  )} on ${day(open.points[1]!.date)}.`}
            </Typography>
            {open.kind === "fib" && (
              <Typography variant="caption" color="text.secondary" component="div">
                {fibPrices(open.points[0]!.price, open.points[1]!.price)
                  .filter((f) => f.level > 0 && f.level < 1)
                  .map((f) => `${(f.level * 100).toFixed(1)}% at ${money(f.price)}`)
                  .join(" · ")}
              </Typography>
            )}
            <TextField
              size="small"
              label="Name (optional)"
              placeholder="e.g. Floor since March"
              value={label}
              onChange={(e) => setLabel(e.target.value.slice(0, 60))}
              onKeyDown={(e) => e.key === "Enter" && close()}
            />
            <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
              <Typography variant="caption" color="text.secondary">
                Color
              </Typography>
              {DRAWING_COLORS.map((c) => (
                <Box
                  key={c}
                  component="button"
                  aria-label={`Color ${c}`}
                  onClick={() => onEdit(open.id, { color: c })}
                  sx={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    bgcolor: c,
                    border: 2,
                    borderColor: open.color === c ? "text.primary" : "transparent",
                    cursor: "pointer",
                    p: 0,
                  }}
                />
              ))}
            </Stack>
            {open.kind === "trend" && (
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={open.extend !== false}
                    onChange={(e) => onEdit(open.id, { extend: e.target.checked })}
                  />
                }
                label={<Typography variant="body2">Keep going to today</Typography>}
              />
            )}
            {open.kind === "level" && (
              <Box>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<NotificationsActiveOutlinedIcon />}
                  onClick={async () => setAlertMsg(await onAlert(open.points[0]!.price))}
                >
                  Alert me at {money(open.points[0]!.price)}
                </Button>
                {alertMsg && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    component="div"
                    sx={{ mt: 0.5 }}
                  >
                    {alertMsg}
                  </Typography>
                )}
              </Box>
            )}
            <Stack direction="row" sx={{ justifyContent: "space-between" }}>
              <Button
                size="small"
                color="error"
                startIcon={<DeleteOutlineIcon />}
                onClick={() => {
                  onDelete(open.id);
                  setAnchor(null);
                }}
              >
                Delete
              </Button>
              <Button size="small" variant="contained" onClick={close}>
                Done
              </Button>
            </Stack>
          </Stack>
        )}
      </Popover>
    </Stack>
  );
}
