"use client";

import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { FIRST_DATA_YEAR, REFRESH_TIMES, type DataSettings } from "@strategy-lab/shared";
import { useEffect, useState } from "react";
import { TextLink } from "@/components/links";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { EnvName, KeyChip, SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

const DEFAULT = "default";

const day = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** "4:30 PM" New York time in this browser's own time zone, if it differs. */
function localTime(minutes: number): string | null {
  const now = new Date();
  const ny = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => Number(ny.find((p) => p.type === t)?.value);
  // How far New York's wall clock is from UTC right now.
  const nyAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  const offset = nyAsUtc - Math.floor(now.getTime() / 60_000) * 60_000;
  const at = new Date(Date.UTC(get("year"), get("month") - 1, get("day"), 0, minutes) - offset);
  const local = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const nyLabel = at.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
  return local === nyLabel ? null : local;
}

export function DataForm({
  initial,
  envStartYear,
  thisYear,
  keys,
  coverage,
}: {
  initial: DataSettings;
  envStartYear: number;
  thisYear: number;
  keys: { alpaca: boolean; tiingo: boolean };
  coverage: { first: string | null; last: string | null; symbols: number };
}) {
  const { value, update, reset, state, error } = useSettingsSection("data", initial);
  const [yourTime, setYourTime] = useState<string | null>(null);
  useEffect(() => setYourTime(localTime(value.refreshAt)), [value.refreshAt]);
  const years: number[] = [];
  for (let y = FIRST_DATA_YEAR; y <= thisYear; y++) years.push(y);

  return (
    <Stack spacing={3}>
      <SettingsGroup
        footer={
          coverage.last
            ? `Prices stored for ${coverage.symbols} tickers, ${day(coverage.first!)} to ${day(coverage.last)}. Downloads and their progress are on the System page.`
            : "No prices downloaded yet. Downloads and their progress are on the System page."
        }
      >
        <SettingRow
          htmlFor="data-nightly"
          label="Download new prices every evening"
          description="After each trading day the lab fetches that day's prices, then updates Today, your pots, the screener, news and politicians' trades. Leave it on unless you're travelling with the laptop shut."
          control={
            <Switch
              id="data-nightly"
              checked={value.nightly}
              onChange={(e) => update({ nightly: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="data-time"
          label="Start time"
          disabled={!value.nightly}
          description={
            <>
              New York time, on weekdays. The market closes at 4:00 PM and prices settle by 4:30.
              Pick later if your computer is busy then. If the lab isn't running then, it catches up
              the next time it is.
              {yourTime && <> That&apos;s {yourTime} where you are.</>}
            </>
          }
          control={
            <TextField
              id="data-time"
              select
              size="small"
              value={value.refreshAt}
              disabled={!value.nightly}
              onChange={(e) => update({ refreshAt: Number(e.target.value) })}
              sx={{ minWidth: 140 }}
            >
              {REFRESH_TIMES.map((t) => (
                <MenuItem key={t.value} value={t.value}>
                  {t.label}
                </MenuItem>
              ))}
            </TextField>
          }
        />
        <SettingRow
          htmlFor="data-start"
          label="History for new stocks starts in"
          description="How far back to download when you add a stock. More years make backtests more honest; the free Alpaca history begins in 2016. Stocks already downloaded keep what they have."
          control={
            <TextField
              id="data-start"
              select
              size="small"
              value={value.startYear ?? DEFAULT}
              onChange={(e) =>
                update({ startYear: e.target.value === DEFAULT ? null : Number(e.target.value) })
              }
              sx={{ minWidth: 160 }}
            >
              <MenuItem value={DEFAULT}>Default ({envStartYear})</MenuItem>
              {years.map((y) => (
                <MenuItem key={y} value={y}>
                  {y}
                </MenuItem>
              ))}
            </TextField>
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title="Keys"
        description="Market data keys live in .env.local on your computer, never in the database. After changing one, restart the app."
      >
        <SettingRow
          label="Alpaca"
          description={
            <>
              Needed for prices. Free paper-trading account keys:{" "}
              <EnvName>ALPACA_API_KEY_ID</EnvName> and <EnvName>ALPACA_API_SECRET_KEY</EnvName>.
            </>
          }
          control={<KeyChip set={keys.alpaca} />}
        />
        <SettingRow
          label="Tiingo"
          description={
            <>
              Optional second opinion when checking prices (<EnvName>TIINGO_API_TOKEN</EnvName>).
            </>
          }
          control={<KeyChip set={keys.tiingo} optional />}
        />
      </SettingsGroup>

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Want to download right now? Use the <TextLink href="/system">System page</TextLink>.
      </Typography>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
