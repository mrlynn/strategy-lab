"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import {
  MAX_PER_HOUR_CHOICES,
  cleanHandle,
  cleanNtfyServer,
  cleanNtfyTopic,
  notifyChannels,
  phoneMessage,
  type NotifySettings,
} from "@strategy-lab/shared";
import { useState } from "react";
import { TextLink } from "@/components/links";
import { RunAction } from "@/components/settings/RunAction";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { EnvName, SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";
import { sendTestMessage } from "../phone-actions";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

function randomTopic(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return `strategy-lab-${Array.from(bytes, (b) => (b % 36).toString(36)).join("")}`;
}

export function NotifyForm({
  initial,
  isMac,
  phoneOn,
  ntfyTokenSet,
  lastSentAt,
  lastError,
}: {
  initial: NotifySettings;
  isMac: boolean;
  phoneOn: boolean;
  ntfyTokenSet: boolean;
  lastSentAt: string | null;
  lastError: { at: string; message: string } | null;
}) {
  const { value, update, reset, state, error } = useSettingsSection("notify", initial);
  // Typed text is saved when it's valid, so a half-typed number doesn't flicker away.
  const [to, setTo] = useState(initial.imessage.to);
  const [server, setServer] = useState(initial.ntfy.server);
  const [topic, setTopic] = useState(initial.ntfy.topic);
  const ready = notifyChannels(value, isMac).length > 0;
  const sample = phoneMessage([{ kind: "alert", title: "NVDA closed above $140.00" }], {
    hideAmounts: value.hideAmounts,
    link: null,
  });
  const off = !value.on;

  return (
    <Stack spacing={3}>
      <SettingsGroup
        footer={
          <>
            Only a one-line message leaves this computer, like: <b>{sample}</b>. Never your
            holdings, balances or anything else. {lastSentAt && `Last sent ${when(lastSentAt)}.`}
          </>
        }
      >
        <SettingRow
          htmlFor="notify-on"
          label="Send alerts to my phone"
          description="When something in the app would pop up (an alert you set, a rule's buy or sell, your daily loss limit), your phone gets a short message too. The worker sends it, so the app window doesn't need to be open."
          control={
            <Switch
              id="notify-on"
              checked={value.on}
              onChange={(e) => update({ on: e.target.checked })}
            />
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title="How to send"
        description="Pick one or both. Each needs a one-time step on your phone."
      >
        <SettingRow
          htmlFor="notify-imessage"
          disabled={!isMac}
          label="Messages (iMessage)"
          description={
            isMac
              ? "Your Mac sends an iMessage to your own phone number or Apple ID, end-to-end encrypted by Apple. No new app or account. The first time, your Mac asks whether Strategy Lab may use Messages: say OK."
              : "Only when the app runs on a Mac. Use ntfy below instead."
          }
          control={
            <Switch
              id="notify-imessage"
              disabled={!isMac}
              checked={value.imessage.on && isMac}
              onChange={(e) =>
                update((v) => ({ ...v, imessage: { ...v.imessage, on: e.target.checked } }))
              }
            />
          }
        >
          {isMac && value.imessage.on && (
            <TextField
              size="small"
              fullWidth
              label="Your phone number or Apple ID email"
              placeholder="+1 555 123 4567"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                const clean = cleanHandle(e.target.value);
                if (clean || !e.target.value.trim())
                  update((v) => ({ ...v, imessage: { ...v.imessage, to: clean } }));
              }}
              error={Boolean(to.trim()) && !cleanHandle(to)}
              helperText={
                to.trim() && !cleanHandle(to)
                  ? "That doesn't look like a phone number (with country code, like +1) or an email."
                  : "Use your own. A message from you to you shows up in Messages on your phone."
              }
              slotProps={{ htmlInput: { autoComplete: "off", inputMode: "email" } }}
            />
          )}
        </SettingRow>
        <SettingRow
          htmlFor="notify-ntfy"
          label="ntfy push notifications"
          description={
            <>
              A free app for iPhone and Android that shows pushes from a &quot;topic&quot;, a
              private name you make up. Works on any computer. The message passes through the ntfy
              server: the free public one (ntfy.sh) or one you run yourself on this computer,
              reached over Tailscale. See the{" "}
              <TextLink
                href="https://docs.ntfy.sh/subscribe/phone/"
                target="_blank"
                rel="noreferrer"
              >
                ntfy phone guide
              </TextLink>
              .
            </>
          }
          control={
            <Switch
              id="notify-ntfy"
              checked={value.ntfy.on}
              onChange={(e) => update((v) => ({ ...v, ntfy: { ...v.ntfy, on: e.target.checked } }))}
            />
          }
        >
          {value.ntfy.on && (
            <Stack spacing={1.5}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  size="small"
                  fullWidth
                  label="Topic (subscribe to this in the ntfy app)"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    const clean = cleanNtfyTopic(e.target.value);
                    if (clean || !e.target.value.trim())
                      update((v) => ({ ...v, ntfy: { ...v.ntfy, topic: clean } }));
                  }}
                  error={Boolean(topic.trim()) && !cleanNtfyTopic(topic)}
                  helperText="Anyone who knows the topic can read its messages, so keep it long and random."
                  slotProps={{ htmlInput: { autoComplete: "off", spellCheck: false } }}
                />
                <Button
                  variant="outlined"
                  size="small"
                  sx={{ alignSelf: { sm: "flex-start" }, mt: { sm: 0.25 }, whiteSpace: "nowrap" }}
                  onClick={() => {
                    const t = randomTopic();
                    setTopic(t);
                    update((v) => ({ ...v, ntfy: { ...v.ntfy, topic: t } }));
                  }}
                >
                  Make one up
                </Button>
              </Stack>
              <TextField
                size="small"
                fullWidth
                label="Server"
                value={server}
                onChange={(e) => setServer(e.target.value)}
                onBlur={() => {
                  const clean = cleanNtfyServer(server);
                  setServer(clean);
                  update((v) => ({ ...v, ntfy: { ...v.ntfy, server: clean } }));
                }}
                helperText={
                  <>
                    https://ntfy.sh is free and public. For a private server, put its access token
                    in .env.local as <EnvName>NTFY_TOKEN</EnvName>{" "}
                    {ntfyTokenSet ? "(it's set)." : "(not set)."}
                  </>
                }
                slotProps={{ htmlInput: { autoComplete: "off", spellCheck: false } }}
              />
            </Stack>
          )}
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="What to send">
        <SettingRow
          htmlFor="what-alerts"
          label="Price alerts you set"
          description="On a stock page or the Watchlist: “tell me when NVDA goes above $150”."
          control={
            <Switch
              id="what-alerts"
              checked={value.what.alerts}
              onChange={(e) =>
                update((v) => ({ ...v, what: { ...v.what, alerts: e.target.checked } }))
              }
            />
          }
        />
        <SettingRow
          htmlFor="what-signals"
          label="Your rules' buy and sell signals each evening"
          description="After the evening price download, when a rule you follow on the Today page says buy or sell at the next open."
          control={
            <Switch
              id="what-signals"
              checked={value.what.signals}
              onChange={(e) =>
                update((v) => ({ ...v, what: { ...v.what, signals: e.target.checked } }))
              }
            />
          }
        />
        <SettingRow
          htmlFor="what-rules"
          label="Heads-ups during the day"
          description="While the market is open: “if it closed now, your rule would say buy”. Only if heads-ups are on in the Trading desk."
          control={
            <Switch
              id="what-rules"
              checked={value.what.rules}
              onChange={(e) =>
                update((v) => ({ ...v, what: { ...v.what, rules: e.target.checked } }))
              }
            />
          }
        />
        <SettingRow
          htmlFor="what-loss"
          label="Daily loss limit"
          description="When your day trades get close to, or reach, the most you said you'd lose in a day."
          control={
            <Switch
              id="what-loss"
              checked={value.what.lossLimit}
              onChange={(e) =>
                update((v) => ({ ...v, what: { ...v.what, lossLimit: e.target.checked } }))
              }
            />
          }
        />
      </SettingsGroup>

      <SettingsGroup title="Privacy and quiet">
        <SettingRow
          htmlFor="hide-amounts"
          label="Hide dollar amounts"
          description="Every dollar figure becomes $•••, in case someone sees your lock screen."
          control={
            <Switch
              id="hide-amounts"
              checked={value.hideAmounts}
              onChange={(e) => update({ hideAmounts: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="quiet"
          label="Quiet at night"
          description="Nothing between 10 PM and 7 AM by this computer's clock. What comes in overnight arrives as one message in the morning."
          control={
            <Switch
              id="quiet"
              checked={value.quietAtNight}
              onChange={(e) => update({ quietAtNight: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="add-link"
          disabled={!phoneOn}
          label="Add a link to open the app"
          description={
            phoneOn
              ? "Each message ends with the app's phone address, so a tap opens the alert."
              : "Turn on Use on your phone first; the link only works on your own network or Tailscale."
          }
          control={
            <Switch
              id="add-link"
              disabled={!phoneOn}
              checked={value.addLink && phoneOn}
              onChange={(e) => update({ addLink: e.target.checked })}
            />
          }
        />
        <SettingRow
          htmlFor="max-hour"
          label="At most"
          description="A busy day can set off many alerts. Past this, the rest wait and arrive bundled into one message."
          control={
            <TextField
              id="max-hour"
              select
              size="small"
              value={value.maxPerHour}
              onChange={(e) => update({ maxPerHour: Number(e.target.value) })}
              sx={{ minWidth: 190 }}
            >
              {MAX_PER_HOUR_CHOICES.map((n) => (
                <MenuItem key={n} value={n}>
                  {n} messages an hour
                </MenuItem>
              ))}
            </TextField>
          }
        />
      </SettingsGroup>

      <SettingsGroup
        footer={off && ready ? "The test works even while the main switch is off." : undefined}
      >
        <SettingRow
          label="Send a test message"
          description="Sends one message now, every way that's on, so you can see it arrive."
          control={<RunAction label="Send test" action={sendTestMessage} />}
        />
      </SettingsGroup>

      {lastError && (
        <Alert severity="warning">
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            The last message had a problem ({when(lastError.at)})
          </Typography>
          <Typography variant="body2">{lastError.message}</Typography>
        </Alert>
      )}

      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Messages go out only while the app (or <code>npm run dev</code>) is running on this
        computer. Want to open the app itself on your phone? See{" "}
        <TextLink href="/settings/phone">Use on your phone</TextLink>.
      </Typography>

      <SaveStatus state={state} error={error} onReset={reset} />
    </Stack>
  );
}
