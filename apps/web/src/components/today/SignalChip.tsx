import Chip from "@mui/material/Chip";
import type { SignalAction } from "@strategy-lab/shared";

const LOOK: Record<
  SignalAction,
  { label: string; color: "success" | "error" | "info" | "default" }
> = {
  buy: { label: "Buy", color: "success" },
  sell: { label: "Sell", color: "error" },
  hold: { label: "Keep holding", color: "info" },
  wait: { label: "Stay out", color: "default" },
};

/** Long-term holdings get an outlined chip: the signal is information, not a to-do. */
export function SignalChip({ action, muted }: { action: SignalAction; muted?: boolean }) {
  const l = LOOK[action];
  return (
    <Chip
      size="small"
      label={l.label}
      color={l.color}
      variant={muted || action === "wait" ? "outlined" : "filled"}
      sx={{ fontWeight: 600, minWidth: 96 }}
    />
  );
}

export const TRUST_LOOK = {
  good: { label: "Held up in its test", color: "success" },
  caution: { label: "Mixed test record", color: "warning" },
  warning: { label: "Failed its test", color: "error" },
  info: { label: "Too little evidence", color: "default" },
} as const;
