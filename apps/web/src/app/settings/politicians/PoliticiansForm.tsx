"use client";

import Alert from "@mui/material/Alert";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { PoliticianSettings } from "@strategy-lab/shared";
import { TextLink } from "@/components/links";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";

export function PoliticiansForm({
  initial,
  thisYear,
  status,
}: {
  initial: PoliticianSettings;
  thisYear: number;
  status: { lastRunAt: string | null; trades: number; filings: number };
}) {
  const { value, update, reset, state, error } = useSettingsSection("politicians", initial);
  const off = !value.house && !value.senate;
  const back = (n: number) =>
    n === 0 ? `This year only (${thisYear})` : `Since ${thisYear - n} (${n + 1} years)`;

  return (
    <Stack spacing={3}>
      <SettingsGroup
        footer={
          status.lastRunAt
            ? `${status.trades.toLocaleString()} trades from ${status.filings.toLocaleString()} reports so far. Last checked ${new Date(status.lastRunAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.`
            : "Reports haven't been downloaded yet. The first download takes 20 to 40 minutes."
        }
      >
        <SettingRow
          htmlFor="pol-nightly"
          label="Check for new reports every evening"
          description="Members of Congress must report their stock trades within 45 days. The lab looks for new reports after the evening price download, then updates any copy-a-politician pots."
          control={
            <Switch
              id="pol-nightly"
              checked={value.nightly}
              onChange={(e) => update({ nightly: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="pol-years"
          label="Look back"
          description="How many years of reports to read. More years means more history to test copying against, and a longer first download."
          control={
            <TextField
              id="pol-years"
              select
              size="small"
              value={value.yearsBack}
              onChange={(e) => update({ yearsBack: Number(e.target.value) })}
              sx={{ minWidth: 210 }}
            >
              {[0, 1, 2, 3, 4].map((n) => (
                <MenuItem key={n} value={n}>
                  {back(n)}
                </MenuItem>
              ))}
            </TextField>
          }
        />
      </SettingsGroup>

      <SettingsGroup title="Chambers">
        <SettingRow
          htmlFor="pol-house"
          label="House of Representatives"
          description="Reports from the House Clerk's public site. Typed-in reports are read; scanned paper ones are listed but can't be read."
          control={
            <Switch
              id="pol-house"
              checked={value.house}
              onChange={(e) => update({ house: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="pol-senate"
          label="Senate"
          description="Reports from the Senate's public disclosure site. You agreed to its terms for personal, non-commercial use."
          control={
            <Switch
              id="pol-senate"
              checked={value.senate}
              onChange={(e) => update({ senate: e.target.checked })}
            />
          }
        />
      </SettingsGroup>
      {off && (
        <Alert severity="info">
          Both chambers are off, so no new reports will come in. Trades already downloaded stay.
        </Alert>
      )}

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        To check right now, use &quot;Check for new reports&quot; on the{" "}
        <TextLink href="/politicians">Politicians page</TextLink>.
      </Typography>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
