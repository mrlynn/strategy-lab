"use client";

import Alert from "@mui/material/Alert";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import type { AiUsageMonth } from "@strategy-lab/db";
import {
  ANSWER_LENGTHS,
  CLOUD_MODELS,
  type AiSettings,
  type AnswerLength,
  type CloudProvider,
} from "@strategy-lab/shared";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { EnvName, SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

const AUTO = "__auto__";

const gb = (bytes: number) => Math.round(bytes / 1024 ** 3);
/** Small spends need a third decimal to show up at all ($0.004). */
const dollars = (v: number) => `$${v.toFixed(v > 0 && v < 0.1 ? 3 : 2)}`;

export function AiForm({
  initial,
  installed,
  sizes,
  memoryGb,
  suggestion,
  automatic,
  quickAutomatic,
  reachable,
  problem,
  host,
  envModel,
  keyPresent,
  usage,
}: {
  initial: AiSettings;
  installed: string[];
  sizes: Record<string, number>;
  memoryGb: number;
  suggestion: { name: string; why: string };
  automatic: string | null;
  /** The small model "Automatic" would use for the quick take, if any. */
  quickAutomatic: string | null;
  reachable: boolean;
  problem: string | null;
  host: string;
  envModel: string | null;
  keyPresent: boolean;
  usage: AiUsageMonth;
}) {
  const { value, update, reset, state, error } = useSettingsSection("ai", initial);
  const current = value.model ?? automatic;
  const currentGb = current && sizes[current] ? gb(sizes[current]) : null;
  // A model needs its size in memory plus room for the context and the Mac itself.
  const tooBig = currentGb != null && currentGb > memoryGb * 0.75;
  const cloud = value.cloud;
  const setCloud = (patch: Partial<AiSettings["cloud"]>) =>
    update({ cloud: { ...cloud, ...patch } });
  const cm = cloud.provider === "off" ? null : CLOUD_MODELS[cloud.provider];
  const options = [...new Set([...installed, ...(value.model ? [value.model] : [])])].sort();

  return (
    <Stack spacing={3}>
      {problem ? (
        <Alert severity="warning">{problem}</Alert>
      ) : (
        <Alert severity="success">
          Ollama is running on this computer with {installed.length} model
          {installed.length === 1 ? "" : "s"}.{" "}
          {cloud.provider === "off"
            ? "Questions and news never leave your computer."
            : "News and hunch tests stay on your computer; Ask AI uses the cloud model below."}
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
                  {sizes[m] ? ` · ${gb(sizes[m])} GB` : ""}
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
          htmlFor="ai-quick"
          label="Quick take while it works"
          description={
            quickAutomatic || value.quickModel
              ? `A small, fast model (${value.quickModel ?? quickAutomatic}) looks things up and writes a short first answer in seconds, while the main model loads and writes the full one. Its lookups are handed on, so the full answer starts sooner too.`
              : "A small, fast model writes a short first answer in seconds while the main model works. Install one to use it: ollama pull qwen3:8b. (Not needed when the main model is already small.)"
          }
          control={
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <TextField
                select
                size="small"
                value={value.quickModel ?? AUTO}
                onChange={(e) =>
                  update({ quickModel: e.target.value === AUTO ? null : e.target.value })
                }
                disabled={!value.quickTake || !reachable}
                sx={{ minWidth: 160 }}
                aria-label="Quick take model"
              >
                <MenuItem value={AUTO}>
                  Automatic{quickAutomatic ? ` (${quickAutomatic})` : ""}
                </MenuItem>
                {options
                  .filter((m) => m !== current)
                  .map((m) => (
                    <MenuItem key={m} value={m}>
                      {m}
                      {sizes[m] ? ` · ${gb(sizes[m])} GB` : ""}
                    </MenuItem>
                  ))}
              </TextField>
              <Switch
                id="ai-quick"
                checked={value.quickTake}
                onChange={(e) => update({ quickTake: e.target.checked })}
              />
            </Stack>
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

      {tooBig ? (
        <Alert severity="warning">
          {current} is about {currentGb} GB and this computer has {memoryGb} GB of memory, so
          answers will be slow or fail. For this computer, try{" "}
          <code>ollama pull {suggestion.name}</code>: {suggestion.why}.
        </Alert>
      ) : (
        !installed.some((m) => m.startsWith(suggestion.name)) && (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            For a Mac with {memoryGb} GB of memory, the suggested model is{" "}
            <code>{suggestion.name}</code> ({suggestion.why}). Install it with{" "}
            <code>ollama pull {suggestion.name}</code>.
          </Typography>
        )
      )}

      <SettingsGroup
        title="Cloud model (optional, paid)"
        footer={
          <>
            Off unless you turn it on. When on, Ask AI and the morning briefing send the question,
            the fact sheet and what the lookups found to Anthropic, billed to your Anthropic
            account. Hunch tests and the news reading always stay on this computer. Account numbers
            are never sent. It needs <EnvName>ANTHROPIC_API_KEY</EnvName> in .env.local
            {keyPresent ? " (found)" : " (not set yet: add it and restart the app)"}.
          </>
        }
      >
        <SettingRow
          htmlFor="ai-cloud"
          label="Answer with"
          description={
            cm
              ? `${cm.label}: ${cm.hint}. Costs ${cm.perQuestion}. Answers show a "Used the cloud" badge.`
              : "The model on this computer. Free, and nothing leaves it."
          }
          control={
            <TextField
              id="ai-cloud"
              select
              size="small"
              value={cloud.provider}
              onChange={(e) => setCloud({ provider: e.target.value as CloudProvider })}
              sx={{ minWidth: 220 }}
            >
              <MenuItem value="off">This Mac (free)</MenuItem>
              <MenuItem value="haiku">{CLOUD_MODELS.haiku.label} (paid)</MenuItem>
              <MenuItem value="sonnet">{CLOUD_MODELS.sonnet.label} (paid)</MenuItem>
            </TextField>
          }
        />
        <SettingRow
          htmlFor="ai-cap"
          label="Monthly limit"
          description={`When this month's spend reaches it, answers go back to this computer until the 1st. Used so far in ${usage.month}: ${dollars(usage.costUsd)} on ${usage.questions} question${usage.questions === 1 ? "" : "s"}.`}
          control={
            <TextField
              id="ai-cap"
              type="number"
              size="small"
              value={cloud.monthlyCap}
              onChange={(e) => setCloud({ monthlyCap: Number(e.target.value) })}
              slotProps={{
                htmlInput: { min: 0, max: 100, step: 1 },
                input: { startAdornment: "$" },
              }}
              sx={{ width: 120 }}
            />
          }
        />
        <SettingRow
          htmlFor="ai-hide"
          label="Hide my dollar amounts"
          description="Before sending, replaces how much you own (dollar values and share counts of your holdings and stock awards) with “(hidden)”. The cloud model still sees percentages, gains and stock prices."
          control={
            <Switch
              id="ai-hide"
              checked={cloud.hideAmounts}
              onChange={(e) => setCloud({ hideAmounts: e.target.checked })}
            />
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
