"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import type { StrategySpec } from "@strategy-lab/shared";
import { useEffect, useMemo, useState } from "react";
import { MONO_FONT } from "@/fonts";
import {
  fileNameFor,
  linkOrigin,
  shareLink,
  toFileText,
  toShareCode,
  toShared,
} from "@/lib/strategy-share";

/**
 * "Share": the rules on screen as a link, a share code or a file that anyone
 * running Strategy Lab can open in their own app. Nothing is uploaded; the
 * person sends it themselves. Only the rules and a name go in (and their
 * notes if they tick the box).
 */
export function ShareStrategy({
  name,
  notes,
  spec,
  disabled,
}: {
  name: string;
  notes: string;
  spec: StrategySpec;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [shareName, setShareName] = useState(name);
  const [withNotes, setWithNotes] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shared = useMemo(
    () => toShared({ name: shareName, notes, includeNotes: withNotes, spec }),
    [shareName, notes, withNotes, spec],
  );
  useEffect(() => {
    if (!open) return;
    let live = true;
    setCode(null);
    toShareCode(shared)
      .then((c) => live && setCode(c))
      .catch(() => live && setError("This browser can't make share links. Use the file instead."));
    return () => {
      live = false;
    };
  }, [open, shared]);

  const link = code ? shareLink(code, linkOrigin(window.location.origin)) : "";
  const tickers =
    spec.universe.type === "symbols" ? spec.universe.symbols.join(", ") : spec.universe.id;

  const copy = async (text: string, what: string) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
      setToast(`${what} copied. Paste it into a message or email.`);
    } catch {
      setError("Couldn't copy here. Select the text and copy it yourself.");
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([toFileText(shared)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileNameFor(shared.name);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <Button
        variant="text"
        startIcon={<IosShareRoundedIcon />}
        disabled={disabled}
        onClick={() => {
          setShareName(name);
          setError(null);
          setOpen(true);
        }}
      >
        Share
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>Share these rules</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
            Anyone running Strategy Lab can open them in their own app and test them on their own
            computer. Nothing is uploaded anywhere: you send the link or the file yourself.
          </Typography>

          <TextField
            label="Name they'll see"
            size="small"
            fullWidth
            value={shareName}
            onChange={(e) => setShareName(e.target.value)}
            sx={{ mb: 2 }}
          />

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 1 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle2">What&apos;s in it</Typography>
              <Box component="ul" sx={{ pl: 2.5, my: 0.5 }}>
                <Typography component="li" variant="body2">
                  The buy and sell rules, as on screen now
                </Typography>
                <Typography component="li" variant="body2">
                  Tickers: {tickers}
                </Typography>
                <Typography component="li" variant="body2">
                  The name above{withNotes ? " and your notes" : ""}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle2">Never in it</Typography>
              <Box component="ul" sx={{ pl: 2.5, my: 0.5 }}>
                <Typography component="li" variant="body2">
                  Your backtest results and history
                </Typography>
                <Typography component="li" variant="body2">
                  Your starting money (they use their own)
                </Typography>
                <Typography component="li" variant="body2">
                  Your holdings, pots, settings and keys
                </Typography>
              </Box>
            </Box>
          </Stack>

          {notes.trim() && (
            <FormControlLabel
              control={
                <Checkbox checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} />
              }
              label={
                <Typography variant="body2">
                  Include my notes on the idea:{" "}
                  <Box component="span" sx={{ color: "text.secondary" }}>
                    “{notes.trim().slice(0, 120)}
                    {notes.trim().length > 120 ? "…" : ""}”
                  </Box>
                </Typography>
              }
              sx={{ mb: 1 }}
            />
          )}

          <TextField
            label="Share link"
            size="small"
            fullWidth
            value={link || "Making the link…"}
            slotProps={{
              htmlInput: {
                readOnly: true,
                spellCheck: false,
                style: { fontFamily: MONO_FONT, fontSize: 12 },
                onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.target.select(),
              },
            }}
            helperText="Opens in their own app (usually at localhost:3000). If theirs runs somewhere else, they can paste the link or the share code on Strategies › Import."
          />
          {error && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: "wrap", gap: 1 }}>
          <Button onClick={() => setOpen(false)}>Close</Button>
          <Box sx={{ flexGrow: 1 }} />
          <Button
            variant="outlined"
            startIcon={<ContentCopyRoundedIcon />}
            disabled={!code}
            onClick={() => code && copy(code, "Share code")}
          >
            Copy code
          </Button>
          <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={download}>
            Download file
          </Button>
          <Button
            variant="contained"
            startIcon={<LinkRoundedIcon />}
            disabled={!code}
            onClick={() => copy(link, "Link")}
          >
            Copy link
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={!!toast}
        autoHideDuration={3500}
        onClose={() => setToast(null)}
        message={toast}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </>
  );
}
