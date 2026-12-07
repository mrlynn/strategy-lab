"use client";

import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { rangeStartIndex, type RangeId } from "@/lib/growth";
import { GrowthChart, type GrowthLine } from "./GrowthChart";
import { RangePicker } from "./RangePicker";

export interface CompareData {
  dates: string[];
  stocks: { symbol: string; label: string; closes: (number | null)[] }[];
  funds: { symbol: string; label: string; closes: (number | null)[] }[];
}

/** All of your stocks on one growth-of-$100 chart, next to the funds you pick. */
export function CompareExplorer({ data }: { data: CompareData }) {
  const [range, setRange] = useState<RangeId>("5y");
  const [hidden, setHidden] = useState<string[]>([]);
  const [funds, setFunds] = useState<string[]>(() =>
    data.funds.some((f) => f.symbol === "SPY") ? ["SPY"] : [],
  );
  const from = rangeStartIndex(data.dates, range);
  const toggle = (list: string[], s: string) =>
    list.includes(s) ? list.filter((x) => x !== s) : [...list, s];

  const lines: GrowthLine[] = [
    ...data.stocks
      .filter((s) => !hidden.includes(s.symbol))
      .map((s) => ({ symbol: s.symbol, label: s.label, closes: s.closes })),
    ...data.funds
      .filter((f) => funds.includes(f.symbol))
      .map((f) => ({ symbol: f.symbol, label: f.label, closes: f.closes, highlight: true })),
  ];

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary">
          Show the last
        </Typography>
        <RangePicker value={range} onChange={setRange} />
      </Stack>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
        <Typography variant="caption" color="text.secondary" sx={{ width: 110 }}>
          My stocks
        </Typography>
        {data.stocks.map((s) => {
          const sel = !hidden.includes(s.symbol);
          return (
            <Chip
              key={s.symbol}
              label={s.label}
              size="small"
              color={sel ? "primary" : "default"}
              variant={sel ? "filled" : "outlined"}
              onClick={() => setHidden((h) => toggle(h, s.symbol))}
            />
          );
        })}
      </Stack>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
        <Typography variant="caption" color="text.secondary" sx={{ width: 110 }}>
          Compare with
        </Typography>
        {data.funds.map((f) => {
          const sel = funds.includes(f.symbol);
          return (
            <Chip
              key={f.symbol}
              label={f.label}
              size="small"
              color={sel ? "secondary" : "default"}
              variant={sel ? "filled" : "outlined"}
              onClick={() => setFunds((p) => toggle(p, f.symbol))}
            />
          );
        })}
      </Stack>
      <GrowthChart dates={data.dates} lines={lines} from={from} height={420} />
    </Stack>
  );
}
