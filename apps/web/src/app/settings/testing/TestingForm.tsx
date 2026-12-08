"use client";

import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { TEST_PERCENTS, type TestingDefaults } from "@strategy-lab/shared";
import { useEffect, useState } from "react";
import { Term } from "@/components/Term";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** A text box that saves when you leave it (or press Enter), not on every keystroke. */
function CommitField({
  id,
  value,
  onCommit,
  prefix,
  suffix,
  width = 150,
  upper,
}: {
  id: string;
  value: number | string;
  onCommit: (raw: string) => void;
  prefix?: string;
  suffix?: string;
  width?: number;
  upper?: boolean;
}) {
  const shown = typeof value === "number" ? money(value) : value;
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const raw = upper ? text.trim().toUpperCase() : text.replace(/[$,%\s]/g, "");
    if (raw !== String(value)) onCommit(raw);
    else setText(shown);
  };
  return (
    <TextField
      id={id}
      size="small"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      sx={{ width }}
      slotProps={{
        htmlInput: { inputMode: upper ? "text" : "decimal", style: { textAlign: "right" } },
        input: {
          ...(prefix
            ? { startAdornment: <InputAdornment position="start">{prefix}</InputAdornment> }
            : {}),
          ...(suffix
            ? { endAdornment: <InputAdornment position="end">{suffix}</InputAdornment> }
            : {}),
        },
      }}
    />
  );
}

export function TestingForm({ initial }: { initial: TestingDefaults }) {
  const { value, update, reset, state, error } = useSettingsSection("testing", initial);
  const set = (k: keyof TestingDefaults) => (raw: string) =>
    update({ [k]: k === "benchmark" ? raw : Number(raw) } as Partial<TestingDefaults>);
  // What the slippage costs on one $100 share, in dollars.
  const perShare = (100 * value.slippageBps) / 10_000;

  return (
    <Stack spacing={3}>
      <SettingsGroup
        title="New strategies"
        description="What a new strategy starts with, including ones made from examples and from Ask AI's hunches. Each strategy can still change them in its editor."
      >
        <SettingRow
          htmlFor="t-money"
          label="Starting money"
          description="The pretend amount a backtest starts with. It changes the dollar figures, not the percentages."
          control={
            <CommitField
              id="t-money"
              prefix="$"
              value={value.startingMoney}
              onCommit={set("startingMoney")}
            />
          }
        />
        <SettingRow
          htmlFor="t-commission"
          label={<Term k="commission">Commission</Term>}
          description="What the broker charges per buy or sell. Most US brokers charge $0 today; $1 keeps tests on the cautious side."
          control={
            <CommitField
              id="t-commission"
              prefix="$"
              value={value.commission}
              onCommit={set("commission")}
              width={120}
            />
          }
        />
        <SettingRow
          htmlFor="t-slip"
          label={<Term k="slippage">Slippage</Term>}
          description={`The little you lose on every trade by buying a bit above and selling a bit below the quoted price. Counted in hundredths of a percent ("bps"): ${value.slippageBps} bps is ${money(perShare * 100)} cents on a $100 share.`}
          control={
            <CommitField
              id="t-slip"
              value={value.slippageBps}
              onCommit={set("slippageBps")}
              suffix="bps"
              width={120}
            />
          }
        />
        <SettingRow
          htmlFor="t-bench"
          label={<Term k="benchmark">Compare with</Term>}
          description="The fund every test is measured against. SPY (the S&P 500) is the usual yardstick: a strategy that can't beat just holding it isn't worth the effort."
          control={
            <CommitField
              id="t-bench"
              value={value.benchmark}
              onCommit={set("benchmark")}
              upper
              width={110}
            />
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title="Honest testing"
        footer="Nothing is tuned on the test period, so a strategy that only worked on the earlier years shows up as exactly that."
      >
        <SettingRow
          label={
            <>
              <Term k="outOfSample">Test period</Term> size
            </>
          }
          description={`When you don't pick a test start, the last ${value.testPercent}% of the days are kept back as the test period and the rest is the training period. 30% is a good balance.`}
          control={
            <ToggleButtonGroup
              exclusive
              size="small"
              value={value.testPercent}
              onChange={(_, v: number | null) => v && update({ testPercent: v })}
              aria-label="Test period size"
            >
              {TEST_PERCENTS.map((p) => (
                <ToggleButton key={p} value={p}>
                  {p}%
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          }
        />
      </SettingsGroup>

      <SettingsGroup title="Play money">
        <SettingRow
          htmlFor="t-pot"
          label={<Term k="playMoneyPot">New pot amount</Term>}
          description="What a new play-money pot (or a copy-a-politician pot) starts with. You can change it each time."
          control={
            <CommitField
              id="t-pot"
              prefix="$"
              value={value.potAmount}
              onCommit={set("potAmount")}
            />
          }
        />
      </SettingsGroup>

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Strategies and pots you already have keep their own numbers.
      </Typography>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
