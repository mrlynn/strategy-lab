"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import { clockLabel, type NewsSettings } from "@strategy-lab/shared";
import { useState, useTransition } from "react";
import { checkAllNews } from "@/app/news/actions";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { EnvName, KeyChip, SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

type Include = NewsSettings["include"];

const GROUPS: { key: keyof Include; label: string; description: string; unit: string }[] = [
  {
    key: "myStocks",
    label: "My stocks",
    description: "The stocks you've added to follow.",
    unit: "stock",
  },
  {
    key: "holdings",
    label: "What I own",
    description: "Everything in your imported brokerage holdings.",
    unit: "stock",
  },
  {
    key: "awards",
    label: "Stock awards",
    description: "The company behind each of your RSU grants.",
    unit: "stock",
  },
  {
    key: "alerts",
    label: "Price alerts",
    description: "Stocks you've set a price alert on.",
    unit: "stock",
  },
  {
    key: "ticker",
    label: "Price ticker",
    description: "Everything in the strip scrolling across the top.",
    unit: "ticker",
  },
  {
    key: "politicians",
    label: "Politicians you follow",
    description: "What they've reported buying in the last four months.",
    unit: "person followed",
  },
];

const plural = (n: number, unit: string) =>
  n === 1 ? `1 ${unit}` : `${n} ${unit === "person followed" ? "people followed" : `${unit}s`}`;

export function NewsForm({
  initial,
  keys,
  counts,
  total,
  lastRunAt,
  refreshAt,
  dataNightly,
}: {
  initial: NewsSettings;
  keys: { alpaca: boolean; sec: boolean; finnhub: boolean };
  counts: Record<keyof Include, number>;
  /** Tickers the nightly check covers with the saved choices. */
  total: number;
  lastRunAt: string | null;
  refreshAt: number;
  dataNightly: boolean;
}) {
  const { value, update, reset, state, error } = useSettingsSection("news", initial);
  const [checking, startCheck] = useTransition();
  const [checked, setChecked] = useState<string | null>(null);
  const source = (k: keyof NewsSettings["sources"], on: boolean) =>
    update((v) => ({ ...v, sources: { ...v.sources, [k]: on } }));
  const include = (k: keyof Include, on: boolean) =>
    update((v) => ({ ...v, include: { ...v.include, [k]: on } }));
  const noSource =
    !(value.sources.alpaca && keys.alpaca) &&
    !(value.sources.sec && keys.sec) &&
    !(value.sources.finnhub && keys.finnhub);

  return (
    <Stack spacing={3}>
      <SettingsGroup
        footer={
          lastRunAt
            ? `Last checked ${new Date(lastRunAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.`
            : "News hasn't been checked yet."
        }
      >
        <SettingRow
          htmlFor="news-nightly"
          label="Check news every evening"
          description={
            dataNightly
              ? `Right after the evening price download (${clockLabel(refreshAt)} New York time). Opening a stock's page still checks that one stock.`
              : "The evening price download is off (Market data), so this won't run on its own. Opening a stock's page still checks that one stock."
          }
          control={
            <Switch
              id="news-nightly"
              checked={value.nightly}
              onChange={(e) => update({ nightly: e.target.checked })}
            />
          }
        />
        <SettingRow
          label="Check now"
          description="Fetch news for everything below without waiting for the evening. Takes a few minutes; the System page shows progress."
          control={
            <Button
              variant="outlined"
              size="small"
              disabled={checking}
              onClick={() =>
                startCheck(async () => {
                  const r = await checkAllNews();
                  setChecked(
                    r.ok ? "Queued. Results show on the News page as they arrive." : r.error,
                  );
                })
              }
            >
              {checking ? "Queuing…" : "Check news now"}
            </Button>
          }
        >
          {checked && (
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {checked}
            </Typography>
          )}
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup
        title="Sources"
        description="Where news comes from. All three are free. A source needs its key in .env.local on your computer; the app only shows whether each key is there."
      >
        <SettingRow
          htmlFor="src-alpaca"
          label="Alpaca news"
          description="Headlines and press releases, from the same free account as your prices."
          disabled={!keys.alpaca}
          control={
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <KeyChip set={keys.alpaca} />
              <Switch
                id="src-alpaca"
                checked={value.sources.alpaca && keys.alpaca}
                disabled={!keys.alpaca}
                onChange={(e) => source("alpaca", e.target.checked)}
              />
            </Stack>
          }
        />
        <SettingRow
          htmlFor="src-sec"
          label="SEC filings and insider trades"
          description="Official company reports and what executives bought or sold, straight from the SEC."
          disabled={!keys.sec}
          control={
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <KeyChip set={keys.sec} optional />
              <Switch
                id="src-sec"
                checked={value.sources.sec && keys.sec}
                disabled={!keys.sec}
                onChange={(e) => source("sec", e.target.checked)}
              />
            </Stack>
          }
        >
          {!keys.sec && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              The SEC asks for a contact email: add <EnvName>SEC_CONTACT_EMAIL</EnvName> to
              .env.local, then restart the app.
            </Typography>
          )}
        </SettingRow>
        <SettingRow
          htmlFor="src-finnhub"
          label="Finnhub headlines"
          description="About a year of extra headlines per stock, from a free Finnhub account."
          disabled={!keys.finnhub}
          control={
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <KeyChip set={keys.finnhub} optional />
              <Switch
                id="src-finnhub"
                checked={value.sources.finnhub && keys.finnhub}
                disabled={!keys.finnhub}
                onChange={(e) => source("finnhub", e.target.checked)}
              />
            </Stack>
          }
        >
          {!keys.finnhub && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              To use it, get a free key at finnhub.io, add it to .env.local as{" "}
              <EnvName>FINNHUB_API_KEY</EnvName>, then restart the app.
            </Typography>
          )}
        </SettingRow>
      </SettingsGroup>
      {noSource && (
        <Alert severity="warning">
          No news source is on, so there&apos;s nothing to fetch. Turn one on above.
        </Alert>
      )}

      <SettingsGroup title="Reading">
        <SettingRow
          htmlFor="news-ai"
          label="Have the AI read each item"
          description="Your local AI (it runs on your computer, nothing leaves it) says whether each item leans good or bad for the stock and sums up each stock's news. Off means headlines only, and a faster check."
          control={
            <Switch
              id="news-ai"
              checked={value.aiReading}
              onChange={(e) => update({ aiReading: e.target.checked })}
            />
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title="Which stocks get news"
        description="The evening check covers every stock from the groups you leave on."
        footer={`Right now that's ${plural(total, "ticker")}. The more stocks, the longer the evening check takes.`}
      >
        {GROUPS.map((g) => (
          <SettingRow
            key={g.key}
            htmlFor={`inc-${g.key}`}
            label={g.label}
            description={`${g.description} ${plural(counts[g.key], g.unit)} now.`}
            control={
              <Switch
                id={`inc-${g.key}`}
                checked={value.include[g.key]}
                onChange={(e) => include(g.key, e.target.checked)}
              />
            }
          />
        ))}
      </SettingsGroup>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
