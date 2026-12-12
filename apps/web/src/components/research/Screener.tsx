"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import Typography from "@mui/material/Typography";
import {
  CALM_TEXT,
  SCREEN_PRESETS,
  TREND_TEXT,
  calmLabel,
  screenPreset,
  sortStats,
  trendLabel,
  type ScreenSortKey,
  type StockStats,
} from "@strategy-lab/shared";
import { useMemo, useState } from "react";
import { Term } from "@/components/Term";
import { money, pct, signedPct } from "@/lib/format";
import { AddToMyStocksButton } from "./AddToMyStocksButton";
import { StockLogo } from "../stocks/StockLogo";
import { quickLookClick } from "../quicklook/QuickLook";
import { TickerLink } from "@/components/links";

export interface ScreenerRow extends StockStats {
  name: string;
  sector: string;
  onList: boolean;
}

const PAGE = 50;

const COLUMNS: {
  key: ScreenSortKey | null;
  label: React.ReactNode;
  align?: "right";
  defaultDir?: "asc" | "desc";
}[] = [
  { key: "symbol", label: "Company", defaultDir: "asc" },
  { key: null, label: <Term k="sector">Sector</Term> },
  { key: null, label: "Price", align: "right" },
  { key: "y1", label: "1 year", align: "right", defaultDir: "desc" },
  {
    key: "vsSpy1y",
    label: <Term k="sp500">vs S&P 500</Term>,
    align: "right",
    defaultDir: "desc",
  },
  {
    key: "fromHigh52",
    label: <Term k="week52High">From 1-yr high</Term>,
    align: "right",
    defaultDir: "desc",
  },
  { key: "volatility1y", label: <Term k="volatility">Ride</Term>, defaultDir: "asc" },
  { key: null, label: <Term k="trend200">Trend</Term> },
  { key: null, label: "" },
];

const signColor = (v: number | null) =>
  v == null ? undefined : v > 0 ? "success.main" : v < 0 ? "error.main" : undefined;

/**
 * Ready-made filters over the S&P 500 with plain-language explanations.
 * It lists what matched; it never ranks anything as a buy.
 */
export function Screener({ rows, sectors }: { rows: ScreenerRow[]; sectors: readonly string[] }) {
  const [presetId, setPresetId] = useState(SCREEN_PRESETS[0]!.id);
  const [sector, setSector] = useState("");
  const [sort, setSort] = useState(screenPreset(presetId).sort);
  const [shown, setShown] = useState(PAGE);
  const preset = screenPreset(presetId);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of SCREEN_PRESETS)
      out[p.id] = rows.filter((r) => (!sector || r.sector === sector) && p.test(r)).length;
    return out;
  }, [rows, sector]);

  const matches = useMemo(() => {
    const hit = rows.filter((r) => (!sector || r.sector === sector) && preset.test(r));
    return sortStats(hit, sort.key, sort.dir) as ScreenerRow[];
  }, [rows, sector, preset, sort]);

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        {SCREEN_PRESETS.map((p) => (
          <Chip
            key={p.id}
            label={`${p.name} (${counts[p.id] ?? 0})`}
            color={p.id === presetId ? "primary" : "default"}
            variant={p.id === presetId ? "filled" : "outlined"}
            onClick={() => {
              setPresetId(p.id);
              setSort(p.sort);
              setShown(PAGE);
            }}
          />
        ))}
      </Stack>

      <Alert severity="info" variant="outlined" icon={false}>
        <Typography variant="subtitle2">
          {preset.name}: {preset.tagline}
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          <b>What it checks:</b> {preset.rule}
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          <b>The catch:</b> {preset.caution}
        </Typography>
      </Alert>

      <Stack direction="row" sx={{ gap: 2, alignItems: "center", flexWrap: "wrap" }}>
        <FormControl size="small" sx={{ minWidth: 240 }}>
          <InputLabel id="sector-label">Sector</InputLabel>
          <Select
            labelId="sector-label"
            label="Sector"
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setShown(PAGE);
            }}
          >
            <MenuItem value="">All sectors</MenuItem>
            {sectors.map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Typography color="text.secondary">
          {matches.length} of{" "}
          {sector ? rows.filter((r) => r.sector === sector).length : rows.length} companies match.
          Click one to research it.
        </Typography>
      </Stack>

      <Card>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {COLUMNS.map((c, i) => (
                  <TableCell key={i} align={c.align}>
                    {c.key ? (
                      <TableSortLabel
                        active={sort.key === c.key}
                        direction={sort.key === c.key ? sort.dir : (c.defaultDir ?? "desc")}
                        onClick={() =>
                          setSort((cur) =>
                            cur.key === c.key
                              ? { key: c.key, dir: cur.dir === "asc" ? "desc" : "asc" }
                              : { key: c.key!, dir: c.defaultDir ?? "desc" },
                          )
                        }
                      >
                        {c.label}
                      </TableSortLabel>
                    ) : (
                      c.label
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {matches.slice(0, shown).map((r) => {
                const calm = calmLabel(r.volatility1y);
                const trend = trendLabel(r);
                return (
                  <TableRow
                    key={r.symbol}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={quickLookClick(r.symbol)}
                    onAuxClick={quickLookClick(r.symbol)}
                  >
                    <TableCell sx={{ maxWidth: 280 }}>
                      <Stack direction="row" sx={{ gap: 1.25, alignItems: "center" }}>
                        <StockLogo symbol={r.symbol} size={32} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700 }}>
                            <TickerLink symbol={r.symbol} />
                          </Typography>
                          <Typography variant="body2" color="text.secondary" noWrap>
                            {r.name}
                          </Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{r.sector}</Typography>
                    </TableCell>
                    <TableCell align="right">{money(r.lastClose)}</TableCell>
                    <TableCell align="right" sx={{ color: signColor(r.change.y1) }}>
                      {signedPct(r.change.y1, 0)}
                    </TableCell>
                    <TableCell align="right" sx={{ color: signColor(r.vsSpy1y) }}>
                      {signedPct(r.vsSpy1y, 0)}
                    </TableCell>
                    <TableCell align="right">
                      {r.fromHigh52 > -0.005 ? "At high" : pct(r.fromHigh52, 0)}
                    </TableCell>
                    <TableCell>
                      {calm ? `${CALM_TEXT[calm]} (${pct(r.volatility1y, 0)})` : "—"}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        variant="outlined"
                        color={trend === "up" ? "success" : trend === "down" ? "error" : "default"}
                        label={TREND_TEXT[trend].label}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <AddToMyStocksButton
                        symbol={r.symbol}
                        onList={r.onList}
                        size="small"
                        compact
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
              {matches.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLUMNS.length}>
                    <Typography color="text.secondary" sx={{ py: 2 }}>
                      Nothing matches right now. Try another filter or sector.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
      </Card>
      {matches.length > shown && (
        <Box>
          <Button onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, matches.length - shown)} more
          </Button>
        </Box>
      )}
    </Stack>
  );
}
