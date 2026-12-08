"use client";

import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { TextLink } from "@/components/links";
import { rangeStartIndex, type RangeId } from "@/lib/growth";
import { GrowthChart, type GrowthLine } from "./GrowthChart";
import { RangePicker } from "./RangePicker";

export interface ExplorerData {
  symbol: string;
  dates: string[];
  close: number[];
  /** Funds and other stocks to compare with, closes aligned to `dates`. */
  compare: { symbol: string; label: string; group: string; closes: (number | null)[] }[];
}

/** The stock next to market funds and your other stocks, in percent change. */
export function StockExplorer({ data }: { data: ExplorerData }) {
  const [range, setRange] = useState<RangeId>("5y");
  const [picked, setPicked] = useState<string[]>(() =>
    data.compare.some((c) => c.symbol === "SPY") ? ["SPY"] : [],
  );
  const from = rangeStartIndex(data.dates, range);

  const lines: GrowthLine[] = [
    { symbol: data.symbol, label: data.symbol, closes: data.close, highlight: true },
    ...data.compare
      .filter((c) => picked.includes(c.symbol))
      .map((c) => ({ symbol: c.symbol, label: c.label, closes: c.closes })),
  ];
  const groups = [...new Set(data.compare.map((c) => c.group))];

  return (
    <Card>
      <CardContent>
        <Typography variant="h2" data-jump-label="vs the market" gutterBottom>
          Compared with the market
        </Typography>
        <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap", mb: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Show the last
          </Typography>
          <RangePicker value={range} onChange={setRange} />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Each line shows how much it rose or fell, in percent, since the first day shown, so a $30
          stock and a $500 fund can share one chart. Dividends count as reinvested. The table shows
          each one&apos;s price on the first and last day (older prices are adjusted for splits and
          dividends). Pick what to compare with:
        </Typography>
        <Stack spacing={1} sx={{ mb: 2 }}>
          {groups.map((g) => (
            <Stack key={g} direction="row" sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
              <Typography variant="caption" color="text.secondary" sx={{ width: 110 }}>
                {g}
              </Typography>
              {data.compare
                .filter((c) => c.group === g)
                .map((c) => {
                  const sel = picked.includes(c.symbol);
                  return (
                    <Chip
                      key={c.symbol}
                      label={c.label}
                      size="small"
                      color={sel ? "primary" : "default"}
                      variant={sel ? "filled" : "outlined"}
                      onClick={() =>
                        setPicked((p) => (sel ? p.filter((s) => s !== c.symbol) : [...p, c.symbol]))
                      }
                    />
                  );
                })}
            </Stack>
          ))}
        </Stack>
        <GrowthChart dates={data.dates} lines={lines} from={from} />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Beating the S&amp;P 500 over one stretch doesn&apos;t mean a stock will keep doing it.
          Compare the worst drop too: a stock that grew more but fell much harder along the way was
          a bumpier ride. To line it up against any other ticker, with risk numbers and how they
          move together, use{" "}
          <TextLink href={`/compare?symbols=${data.symbol},SPY`}>Compare stocks</TextLink>.
        </Typography>
      </CardContent>
    </Card>
  );
}
