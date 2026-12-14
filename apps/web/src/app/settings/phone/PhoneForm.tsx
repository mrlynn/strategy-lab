"use client";

import CheckCircle from "@mui/icons-material/CheckCircleRounded";
import ErrorOutline from "@mui/icons-material/ErrorOutlineRounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import type { PhoneAddress } from "@strategy-lab/db";
import type { PhoneSettings } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { TextLink } from "@/components/links";
import { RunAction } from "@/components/settings/RunAction";
import { SaveStatus } from "@/components/settings/SaveStatus";
import { SettingRow, SettingsGroup } from "@/components/settings/SettingsBlocks";
import { useSettingsSection } from "@/components/settings/useSettingsSection";
import type { GatewayStatus } from "@/lib/phone/gateway";
import { DOCS_URL } from "@/lib/support";
import { createPhonePairing, signOutAllPhones, type PairOutcome } from "../phone-actions";

export function PhoneForm({
  initial,
  status,
  appPort,
  addresses,
  onPhone,
}: {
  initial: PhoneSettings;
  status: GatewayStatus;
  appPort: number;
  addresses: PhoneAddress[];
  onPhone: boolean;
}) {
  const router = useRouter();
  const { value, update, reset, state, error } = useSettingsSection("phone", initial);
  const [port, setPort] = useState(String(initial.port));
  const [pair, setPair] = useState<Extract<PairOutcome, { ok: true }> | null>(null);
  const [pairError, setPairError] = useState<string | null>(null);
  const [addressIndex, setAddressIndex] = useState(0);
  const [pending, start] = useTransition();
  const portNum = Number(port);
  const portOk =
    Number.isInteger(portNum) && portNum >= 1024 && portNum <= 65535 && portNum !== appPort;
  const hasTailscale = addresses.some((a) => a.kind === "tailscale");

  // The port opens a moment after the switch is saved: look again shortly after.
  useEffect(() => {
    if (value.on && status.state === "off") {
      const t = setTimeout(() => router.refresh(), 1200);
      return () => clearTimeout(t);
    }
  }, [value.on, status.state, router]);

  const makeCode = (i: number) =>
    start(async () => {
      setPairError(null);
      const r = await createPhonePairing(i);
      if (r.ok) setPair(r);
      else setPairError(r.error);
    });

  return (
    <Stack spacing={3}>
      {onPhone && (
        <Alert severity="info">
          You&apos;re on a phone. Pairing and the switch below are best changed on the computer:
          turning it off here would cut this phone off.
        </Alert>
      )}
      <SettingsGroup footer="Off by default. While it's off, the app only answers on this computer itself.">
        <SettingRow
          htmlFor="phone-on"
          label="Let my phone open the app"
          description="Opens a door for phones on your home Wi-Fi, or on your own Tailscale network when you're out. Your data stays on this computer: the phone only sees the pages you open, and each phone has to be paired with a code from this screen first."
          control={
            <Switch
              id="phone-on"
              checked={value.on}
              disabled={onPhone && value.on}
              onChange={(e) => update({ on: e.target.checked })}
            />
          }
        >
          {value.on && (
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              {status.state === "on" ? (
                <Chip
                  size="small"
                  color="success"
                  icon={<CheckCircle />}
                  label={`Open on port ${status.port}`}
                />
              ) : status.state === "error" ? (
                <Chip size="small" color="error" icon={<ErrorOutline />} label="Couldn't open" />
              ) : (
                <Chip size="small" label="Opening…" />
              )}
              {status.error && (
                <Typography variant="body2" sx={{ color: "error.main" }}>
                  {status.error}
                </Typography>
              )}
            </Stack>
          )}
        </SettingRow>
        <SettingRow
          htmlFor="phone-port"
          label="Port"
          description="The number after the colon in the phone address. Change it only if another program already uses it."
          control={
            <TextField
              id="phone-port"
              size="small"
              value={port}
              disabled={onPhone}
              onChange={(e) => setPort(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
              onBlur={() => {
                if (portOk && portNum !== value.port) update({ port: portNum });
                else setPort(String(value.port));
              }}
              error={!portOk}
              sx={{ width: 110 }}
              slotProps={{ htmlInput: { inputMode: "numeric" } }}
            />
          }
        />
      </SettingsGroup>

      {value.on && status.state === "on" && !onPhone && (
        <SettingsGroup
          title="Pair a phone"
          description="Each phone signs in once by scanning a code. The code works one time, for five minutes."
          footer="Your phone and this computer need to be on the same Wi-Fi, or both on Tailscale."
        >
          <SettingRow
            label="Show a code to scan"
            description="Point the phone's camera at the code and tap the link. The phone stays signed in for a week of use; you can sign every phone out below."
            control={
              <Button
                variant="contained"
                disabled={pending || !addresses.length}
                onClick={() => makeCode(addressIndex)}
              >
                {pending ? "Making a code…" : "Pair a phone"}
              </Button>
            }
          >
            {pairError && <Alert severity="error">{pairError}</Alert>}
            {!addresses.length && (
              <Alert severity="warning">
                This computer isn&apos;t on a home network or Tailscale right now, so a phone
                can&apos;t reach it.
              </Alert>
            )}
          </SettingRow>
          <SettingRow
            label="Addresses"
            description="Where a paired phone finds the app. Add one to your phone's home screen for an app-like icon."
          >
            <Stack spacing={0.75}>
              {addresses.map((a) => (
                <Stack
                  key={a.url}
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "baseline", flexWrap: "wrap" }}
                >
                  <Typography variant="body2" sx={{ color: "text.secondary", minWidth: 160 }}>
                    {a.label}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                      wordBreak: "break-all",
                    }}
                  >
                    {a.url}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </SettingRow>
        </SettingsGroup>
      )}

      <SettingsGroup
        title="Away from home"
        description="Your home Wi-Fi address only works at home. For anywhere else, use Tailscale: a free app that links your own devices in a private, encrypted network. No website, nothing public."
        footer={
          <>
            Step by step:{" "}
            <TextLink href={`${DOCS_URL}/phone/`} target="_blank" rel="noreferrer">
              Use Strategy Lab on your phone
            </TextLink>
            .
          </>
        }
      >
        <SettingRow
          label="Tailscale"
          description={
            hasTailscale
              ? "Tailscale is running on this computer. Pair with the Tailscale address and the phone works anywhere it has Tailscale on."
              : "Not found on this computer. Install Tailscale on this computer and your phone, sign in to both with the same account, then come back here."
          }
          control={
            hasTailscale ? (
              <Chip size="small" color="success" icon={<CheckCircle />} label="Found" />
            ) : (
              <Button
                variant="outlined"
                size="small"
                href="https://tailscale.com/download"
                target="_blank"
                rel="noreferrer"
              >
                Get Tailscale
              </Button>
            )
          }
        />
      </SettingsGroup>

      <SettingsGroup title="Signed-in phones">
        <SettingRow
          label="Sign out every phone"
          description="Lost a phone, or paired one you shouldn't have? This signs out every paired phone at once. Pair again to use one."
          control={
            <RunAction
              label="Sign out phones"
              destructive
              action={signOutAllPhones}
              confirm={{
                title: "Sign out every phone?",
                body: "Every paired phone is signed out right away. This computer stays signed in.",
                yes: "Sign out phones",
              }}
            />
          }
        />
      </SettingsGroup>

      <SaveStatus state={state} error={error} onReset={reset} />

      <Dialog open={Boolean(pair)} onClose={() => setPair(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Scan with your phone&apos;s camera</DialogTitle>
        <DialogContent>
          {pair && (
            <Stack spacing={2} sx={{ alignItems: "center" }}>
              {addresses.length > 1 && (
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={addressIndex}
                  onChange={(_, i: number | null) => {
                    if (i == null) return;
                    setAddressIndex(i);
                    makeCode(i);
                  }}
                  aria-label="Which address"
                >
                  {addresses.map((a, i) => (
                    <ToggleButton key={a.url} value={i} sx={{ textTransform: "none" }}>
                      {a.label}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
              )}
              <Box
                role="img"
                aria-label="QR code that signs your phone in"
                sx={{
                  width: 240,
                  height: 240,
                  bgcolor: "#fff",
                  p: 1,
                  borderRadius: 2,
                  "& svg": { width: "100%", height: "100%" },
                }}
                // The QR library's own SVG for a link this server just made.
                dangerouslySetInnerHTML={{ __html: pair.svg }}
              />
              <Countdown until={pair.expiresAt} />
              <Typography
                variant="caption"
                sx={{ color: "text.secondary", wordBreak: "break-all", textAlign: "center" }}
              >
                Or type it into the phone&apos;s browser: {pair.url}
              </Typography>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => makeCode(addressIndex)} disabled={pending}>
            New code
          </Button>
          <Button variant="contained" onClick={() => setPair(null)}>
            Done
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((Date.parse(until) - now) / 1000));
  return (
    <Typography variant="body2" sx={{ color: left ? "text.secondary" : "error.main" }}>
      {left
        ? `Works once, for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} more`
        : "This code has expired. Press New code."}
    </Typography>
  );
}
