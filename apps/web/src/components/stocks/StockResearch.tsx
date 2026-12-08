"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useCallback, useMemo, useState } from "react";
import {
  TradingChart,
  quickWindow,
  windowIndexes,
  type DateWindow,
} from "@/components/chart/TradingChart";
import { Term } from "@/components/Term";
import { WhatIfPanel, type OwnedPosition } from "@/components/whatif/WhatIfPanel";
import type { AlertView, ChartData, NoteView } from "@/lib/chart-types";
import { RiskView } from "./RiskView";
import { StockWatch } from "./StockWatch";
import { day, money, pct, signedPct } from "@/lib/format";
import { changeBetween, fillForward, worstDropBetween } from "@/lib/whatif";

/** Facts about whatever stretch of time is on the chart. */
function OnScreen({ data, w }: { data: ChartData; w: DateWindow }) {
  const [a, b] = windowIndexes(data.dates, w);
  const tr = useMemo(() => data.c.map((v, i) => v * data.divFactor[i]!), [data]);
  const spy = useMemo(() => fillForward(data.spy), [data.spy]);
  if (b <= a) return null;
  let hi = a;
  let lo = a;
  for (let k = a; k <= b; k++) {
    if (data.h[k]! > data.h[hi]!) hi = k;
    if (data.l[k]! < data.l[lo]!) lo = k;
  }
  const avgVol = data.v.slice(a, b + 1).reduce((s, v) => s + v, 0) / (b - a + 1);
  const change = changeBetween(tr, a, b);
  const items = [
    {
      label: <Term k="totalReturn">Change</Term>,
      value: signedPct(change),
      color: change == null ? undefined : change >= 0 ? "success.main" : "error.main",
      sub: `${money(data.c[a])} → ${money(data.c[b])}`,
    },
    {
      label: "S&P 500 same days",
      value: signedPct(changeBetween(spy, a, b)),
      sub: "SPY, dividends in",
    },
    { label: "Highest", value: money(data.h[hi]), sub: day(data.dates[hi]) },
    { label: "Lowest", value: money(data.l[lo]), sub: day(data.dates[lo]) },
    {
      label: <Term k="maxDrawdown">Worst drop</Term>,
      value: pct(worstDropBetween(tr, a, b)),
      sub: "From a high to a later low",
    },
    {
      label: <Term k="volume">Avg volume</Term>,
      value: avgVol >= 1e6 ? `${(avgVol / 1e6).toFixed(1)}M` : `${Math.round(avgVol / 1e3)}K`,
      sub: "Shares a day",
    },
  ];
  return (
    <Box>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
        On screen: {day(data.dates[a])} to {day(data.dates[b])} ({b - a + 1} trading days)
      </Typography>
      <Grid container spacing={2}>
        {items.map((m, k) => (
          <Grid key={k} size={{ xs: 6, sm: 4, md: 2 }}>
            <Typography variant="caption" color="text.secondary">
              {m.label}
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 600, color: m.color, lineHeight: 1.3 }}>
              {m.value}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {m.sub}
            </Typography>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

/** The trading chart, a summary of what's on screen, and what-if scenarios, all linked. */
export function StockResearch({
  data,
  notes,
  alerts,
  owned = null,
}: {
  data: ChartData;
  notes: NoteView[];
  alerts: AlertView[];
  /** Your real position in this stock, if you own it. */
  owned?: OwnedPosition | null;
}) {
  const [shown, setShown] = useState<DateWindow>(() => quickWindow(data.dates, "1y"));
  const [focus, setFocus] = useState<(DateWindow & { key: number }) | null>(null);
  const onShow = useCallback((w: DateWindow) => setFocus({ ...w, key: Date.now() }), []);

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Chart
          </Typography>
          <Stack spacing={2}>
            <TradingChart
              data={data}
              focus={focus}
              onWindowChange={setShown}
              notes={notes}
              alerts={alerts}
            />
            <OnScreen data={data} w={shown} />
          </Stack>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            What if…
          </Typography>
          <WhatIfPanel data={data} onShow={onShow} suggested={shown} owned={owned} />
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Alerts and notes
          </Typography>
          <StockWatch
            symbol={data.symbol}
            firstDate={data.dates[0]!}
            lastDate={data.dates.at(-1)!}
            lastClose={data.c.at(-1)!}
            notes={notes}
            alerts={alerts}
            onShow={onShow}
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Typography variant="h2" gutterBottom>
            Risk: how rough was the ride?
          </Typography>
          <RiskView data={data} onShow={onShow} />
        </CardContent>
      </Card>
    </Stack>
  );
}
