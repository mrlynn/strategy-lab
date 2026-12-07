"use client";

import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { RANGES, type RangeId } from "@/lib/growth";

export function RangePicker({
  value,
  onChange,
}: {
  value: RangeId;
  onChange: (r: RangeId) => void;
}) {
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      onChange={(_, v: RangeId | null) => v && onChange(v)}
      aria-label="Time range"
    >
      {RANGES.map((r) => (
        <ToggleButton key={r.id} value={r.id}>
          {r.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
