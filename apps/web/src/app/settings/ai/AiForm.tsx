"use client";

import Alert from "@mui/material/Alert";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { ANSWER_LENGTHS, type AiSettings, type AnswerLength } from "@strategy-lab/shared";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { EnvName, SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

const AUTO = "__auto__";

export function AiForm({
  initial,
  installed,
  automatic,
  reachable,
  problem,
  host,
  envModel,
}: {
  initial: AiSettings;
  installed: string[];
  automatic: string | null;
  reachable: boolean;
  problem: string | null;
  host: string;
  envModel: string | null;
}) {
  const { value, update, reset, state, error } = useSettingsSection("ai", initial);
  const options = [...new Set([...installed, ...(value.model ? [value.model] : [])])].sort();

  return (
    <Stack spacing={3}>
      {problem ? (
        <Alert severity="warning">{problem}</Alert>
      ) : (
        <Alert severity="success">
          Ollama is running on this Mac with {installed.length} model
          {installed.length === 1 ? "" : "s"}. Questions and news never leave your computer.
        </Alert>
      )}

      <SettingsGroup
        footer={
          <>
            Used by Ask AI, &quot;Test a hunch&quot; and the evening news reading. Ollama runs at{" "}
            {host}
            {envModel && (
              <>
                ; <EnvName>AI_MODEL</EnvName> in .env.local ({envModel}) is what Automatic uses
              </>
            )}
            .
          </>
        }
      >
        <SettingRow
          htmlFor="ai-model"
          label="Model"
          description={
            automatic
              ? `Automatic picks the best one you have installed: ${automatic} right now. Bigger models answer better but slower.`
              : "Automatic picks the best one you have installed. Bigger models answer better but slower."
          }
          control={
            <TextField
              id="ai-model"
              select
              size="small"
              value={value.model ?? AUTO}
              onChange={(e) => update({ model: e.target.value === AUTO ? null : e.target.value })}
              disabled={!reachable && !value.model}
              sx={{ minWidth: 220 }}
            >
              <MenuItem value={AUTO}>Automatic{automatic ? ` (${automatic})` : ""}</MenuItem>
              {options.map((m) => (
                <MenuItem key={m} value={m}>
                  {m}
                  {!installed.includes(m) ? " (not installed)" : ""}
                </MenuItem>
              ))}
            </TextField>
          }
        />
        <SettingRow
          htmlFor="ai-think"
          label="Think before answering"
          description="Lets a thinking model (like Qwen) work through the numbers first. Answers get a little better and take noticeably longer."
          control={
            <Switch
              id="ai-think"
              checked={value.think}
              onChange={(e) => update({ think: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="ai-briefing"
          label="Morning briefing on Today"
          description="Once per trading day, Ask AI writes a short briefing on Today: big moves in what you own, rule signals, Congress trades in your stocks and the news leaning. It's written the first time you open Today after new prices arrive."
          control={
            <Switch
              id="ai-briefing"
              checked={value.briefing}
              onChange={(e) => update({ briefing: e.target.checked })}
            />
          }
        />
        <SettingRow
          label="Answer length"
          description={`How much Ask AI writes: ${ANSWER_LENGTHS[value.answerLength].hint.toLowerCase()} (about ${ANSWER_LENGTHS[value.answerLength].words} words). You can always ask it for more.`}
          control={
            <ToggleButtonGroup
              exclusive
              size="small"
              value={value.answerLength}
              onChange={(_, v: AnswerLength | null) => v && update({ answerLength: v })}
              aria-label="Answer length"
            >
              {(Object.keys(ANSWER_LENGTHS) as AnswerLength[]).map((k) => (
                <ToggleButton key={k} value={k}>
                  {ANSWER_LENGTHS[k].label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          }
        />
      </SettingsGroup>

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Whatever you pick, the AI only talks about numbers the app worked out and hands it, and it
        never tells you to buy or sell.
      </Typography>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
