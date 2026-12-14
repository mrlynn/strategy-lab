"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useColorScheme } from "@mui/material/styles";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import { useState } from "react";
import { LabLoader } from "@/components/brand/LabMark";

type Look = "light" | "dark";

/**
 * "Share image": the result as a branded picture (lab report masthead, the
 * headline numbers, the equity curve and the seal) that can be copied straight
 * into a message or saved as a PNG. The picture is made on this computer from
 * the run already stored; nothing is uploaded anywhere.
 */
export function ShareResult({ runId, runLabel }: { runId: string; runLabel: string }) {
  const { mode, systemMode } = useColorScheme();
  const current: Look = (mode === "system" ? systemMode : mode) === "dark" ? "dark" : "light";
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<Look>(current);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const src = `/runs/${runId}/image?theme=${look}`;
  const canCopy =
    typeof window !== "undefined" && "ClipboardItem" in window && !!navigator.clipboard?.write;

  const copy = async () => {
    setError(null);
    try {
      // Hand the clipboard a promise, so the browser still counts it as the click's own action.
      const blob = fetch(src).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.blob();
      });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setToast("Image copied. Paste it into any message or post.");
    } catch {
      setError("Couldn't copy the image here. Use Download instead.");
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        size="small"
        startIcon={<IosShareRoundedIcon />}
        onClick={() => {
          setLook(current);
          setOpen(true);
        }}
      >
        Share image
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>Share this result as an image</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
            Run {runLabel} as a picture: the headline numbers, the curve against the benchmark, and
            the seal. It&apos;s made on your computer from this run; nothing is uploaded.
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={look}
            onChange={(_, v: Look | null) => v && setLook(v)}
            aria-label="Image look"
            sx={{ mb: 2 }}
          >
            <ToggleButton value="light">Light</ToggleButton>
            <ToggleButton value="dark">Dark</ToggleButton>
          </ToggleButtonGroup>
          <Box
            sx={{
              position: "relative",
              aspectRatio: "1200 / 630",
              borderRadius: 2,
              overflow: "hidden",
              bgcolor: "action.hover",
              display: "grid",
              placeItems: "center",
            }}
          >
            {loaded !== src && <LabLoader label="Drawing the image" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={src}
              src={src}
              alt={`Result image for run ${runLabel}`}
              onLoad={() => setLoaded(src)}
              onError={() => {
                setLoaded(src);
                setError("The image couldn't be drawn. Try again in a moment.");
              }}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                opacity: loaded === src ? 1 : 0,
                transition: "opacity 200ms",
              }}
            />
          </Box>
          {error && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setOpen(false)}>Close</Button>
          {canCopy && (
            <Button variant="outlined" startIcon={<ContentCopyRoundedIcon />} onClick={copy}>
              Copy image
            </Button>
          )}
          <Button
            variant="contained"
            startIcon={<DownloadRoundedIcon />}
            href={`${src}&download=1`}
            download
          >
            Download PNG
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
