"use client";

import Check from "@mui/icons-material/CheckRounded";
import DarkMode from "@mui/icons-material/DarkModeOutlined";
import LightMode from "@mui/icons-material/LightModeOutlined";
import SettingsBrightness from "@mui/icons-material/SettingsBrightnessOutlined";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import { useColorScheme } from "@mui/material/styles";
import Switch from "@mui/material/Switch";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {
  ACCENT_COLORS,
  TEXT_SIZES,
  type AccentColor,
  type AppearanceSettings,
  type TextSize,
} from "@strategy-lab/shared";
import { useEffect, useState } from "react";
import { DailyTip } from "@/components/learning/DailyTip";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

export function AppearanceForm({ initial }: { initial: AppearanceSettings }) {
  const { value, update, reset, state, error } = useSettingsSection("appearance", initial);
  const { mode, setMode } = useColorScheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <Stack spacing={3}>
      <SettingsGroup footer="Light or dark is kept by this browser, so your phone and your computer can each have their own.">
        <SettingRow
          label="Appearance"
          description="Automatic follows your computer: light in the day, dark at night if that's how your computer is set."
          control={
            <ToggleButtonGroup
              exclusive
              size="small"
              value={mounted ? (mode ?? "system") : null}
              onChange={(_, v) => v && setMode(v)}
              aria-label="Light or dark"
            >
              <ToggleButton value="light" sx={{ gap: 0.5 }}>
                <LightMode sx={{ fontSize: 17 }} /> Light
              </ToggleButton>
              <ToggleButton value="dark" sx={{ gap: 0.5 }}>
                <DarkMode sx={{ fontSize: 17 }} /> Dark
              </ToggleButton>
              <ToggleButton value="system" sx={{ gap: 0.5 }}>
                <SettingsBrightness sx={{ fontSize: 17 }} /> Automatic
              </ToggleButton>
            </ToggleButtonGroup>
          }
        />
        <SettingRow
          label="Accent color"
          description="The color of buttons, links, switches and the selected item in the sidebar."
          control={
            <Stack
              direction="row"
              spacing={1}
              role="radiogroup"
              aria-label="Accent color"
              sx={{ flexWrap: "wrap" }}
            >
              {(Object.keys(ACCENT_COLORS) as AccentColor[]).map((key) => {
                const c = ACCENT_COLORS[key];
                const on = value.accent === key;
                return (
                  <Tooltip key={key} title={c.label}>
                    <Box
                      component="button"
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={c.label}
                      onClick={() => update({ accent: key })}
                      sx={{
                        width: 24,
                        height: 24,
                        p: 0,
                        border: 0,
                        borderRadius: "50%",
                        cursor: "pointer",
                        display: "grid",
                        placeItems: "center",
                        color: "#fff",
                        bgcolor: c.light,
                        boxShadow: on
                          ? `0 0 0 2px var(--mui-palette-background-paper), 0 0 0 4px ${c.light}`
                          : "inset 0 0 0 0.5px rgba(0 0 0 / 0.2)",
                        '[class~="dark"] &': {
                          bgcolor: c.dark,
                          boxShadow: on
                            ? `0 0 0 2px var(--mui-palette-background-paper), 0 0 0 4px ${c.dark}`
                            : "inset 0 0 0 0.5px rgba(255 255 255 / 0.2)",
                        },
                        "&:focus-visible": { outline: "3px solid", outlineOffset: 3 },
                      }}
                    >
                      {on && <Check sx={{ fontSize: 16 }} />}
                    </Box>
                  </Tooltip>
                );
              })}
            </Stack>
          }
        />
        <SettingRow
          label="Text size"
          description="Makes all the writing and numbers in the app bigger. Handy on a big screen across the room."
          control={
            <ToggleButtonGroup
              exclusive
              size="small"
              value={value.textSize}
              onChange={(_, v: TextSize | null) => v && update({ textSize: v })}
              aria-label="Text size"
            >
              {(Object.keys(TEXT_SIZES) as TextSize[]).map((k) => (
                <ToggleButton key={k} value={k}>
                  {TEXT_SIZES[k].label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          }
        />
      </SettingsGroup>

      <SettingsGroup title="Explanations">
        <SettingRow
          htmlFor="daily-tips"
          label="Daily learning tip"
          description="Show one plain-English financial concept on your first visit each day. Off by default; seen status is kept on this device."
          control={
            <Switch
              id="daily-tips"
              checked={value.dailyTips}
              onChange={(e) => update({ dailyTips: e.target.checked })}
            />
          }
        />
        <DailyTip appearance={value} preview />
        <SettingRow
          htmlFor="page-notes"
          label='Show "What this page means"'
          description="The short note at the top of each page that says what you're looking at. Turn it off once you know your way around; a small link still opens it."
          control={
            <Switch
              id="page-notes"
              checked={value.pageNotes}
              onChange={(e) => update({ pageNotes: e.target.checked })}
            />
          }
        />
      </SettingsGroup>

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Dotted terms (like <i>slippage</i>) always explain themselves when you hover or tap them,
        and the Glossary has every term in plain English.
      </Typography>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
