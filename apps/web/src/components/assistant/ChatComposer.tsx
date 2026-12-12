"use client";

import InfoOutlined from "@mui/icons-material/InfoOutlined";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import AttachFile from "@mui/icons-material/AttachFile";
import Close from "@mui/icons-material/Close";
import Send from "@mui/icons-material/Send";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ATTACHMENT_ACCEPT,
  attachmentSchema,
  MAX_ATTACHMENTS,
  MAX_FILE_BYTES,
  type ChatAttachment,
} from "@/lib/ai/attachments";

export function AttachmentPreview({
  file,
  onRemove,
}: {
  file: ChatAttachment;
  onRemove?: () => void;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 0.75, maxWidth: 200 }}>
      {file.kind === "image" && (
        <Box
          component="img"
          src={`data:${file.mime};base64,${file.data}`}
          alt={file.name}
          sx={{ width: "100%", height: 90, objectFit: "contain" }}
        />
      )}
      <Stack direction="row" sx={{ alignItems: "center" }}>
        <Typography variant="caption" noWrap title={file.name} sx={{ flex: 1 }}>
          {file.name}
        </Typography>
        {onRemove && (
          <IconButton size="small" aria-label={`Remove ${file.name}`} onClick={onRemove}>
            <Close fontSize="small" />
          </IconButton>
        )}
      </Stack>
      {file.kind === "text" && file.truncated && (
        <Typography variant="caption" color="warning.main">
          First 16,000 characters included
        </Typography>
      )}
    </Paper>
  );
}

export function ChatComposer({
  input,
  setInput,
  files,
  setFiles,
  busy,
  onSend,
  onStop,
  onFocus,
  placeholder,
  attachmentsEnabled,
  onReadingChange,
  modelDetails,
}: {
  input: string;
  setInput: (value: string) => void;
  files: ChatAttachment[];
  setFiles: (value: ChatAttachment[]) => void;
  busy: boolean;
  onSend: () => void;
  onStop: () => void;
  onFocus: () => void;
  placeholder: string;
  attachmentsEnabled: boolean;
  onReadingChange: (value: boolean) => void;
  modelDetails?: ReactNode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const uploading = useRef(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [helpAnchor, setHelpAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function addFiles(incoming: File[]) {
    if (busy || uploading.current || !attachmentsEnabled) return;
    uploading.current = true;
    setReading(true);
    onReadingChange(true);
    setError("");
    const next = [...files];
    const errors: string[] = [];
    for (const file of incoming) {
      if (next.length >= MAX_ATTACHMENTS) {
        errors.push("Attach up to four files per message.");
        break;
      }
      if (!file.size || file.size > MAX_FILE_BYTES) {
        errors.push(`${file.name}: choose a nonempty file up to 4 MB.`);
        continue;
      }
      try {
        const form = new FormData();
        form.append("file", file);
        const response = await fetch("/api/assistant/attachments", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not read this attachment.");
        next.push(attachmentSchema.parse(data));
      } catch (e) {
        errors.push(e instanceof Error ? e.message : "Could not read this attachment.");
      }
      if (!mounted.current) break;
    }
    if (mounted.current) {
      setFiles(next);
      setError(errors.join(" "));
      setReading(false);
      onReadingChange(false);
    }
    uploading.current = false;
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.25,
        bgcolor: "background.paper",
        borderColor: dragging ? "primary.main" : "divider",
      }}
      onDragOver={(e) => {
        if (attachmentsEnabled && e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <Stack
        spacing={1}
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!reading && !busy) onSend();
        }}
      >
        {error && (
          <Alert severity="warning" onClose={() => setError("")}>
            {error}
          </Alert>
        )}
        {files.length > 0 && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
            {files.map((file, i) => (
              <AttachmentPreview
                key={i}
                file={file}
                onRemove={
                  busy || reading
                    ? undefined
                    : () => setFiles(files.filter((_, index) => i !== index))
                }
              />
            ))}
          </Stack>
        )}
        <TextField
          fullWidth
          multiline
          minRows={2}
          maxRows={8}
          size="small"
          value={input}
          placeholder={dragging ? "Drop files here" : placeholder}
          disabled={busy}
          onFocus={onFocus}
          onChange={(e) => setInput(e.target.value)}
          onPaste={(e) => {
            const pasted = Array.from(e.clipboardData.files);
            if (pasted.length && attachmentsEnabled) {
              e.preventDefault();
              void addFiles(pasted);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!busy && !reading) onSend();
            }
          }}
          slotProps={{ htmlInput: { maxLength: 2000, "aria-label": placeholder } }}
        />
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          {attachmentsEnabled && (
            <>
              <input
                ref={picker}
                type="file"
                multiple
                accept={ATTACHMENT_ACCEPT}
                hidden
                onChange={(e) => {
                  void addFiles(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
              <IconButton
                aria-label="Attach files or images"
                disabled={busy || reading || files.length >= MAX_ATTACHMENTS}
                onClick={() => picker.current?.click()}
              >
                <AttachFile />
              </IconButton>
            </>
          )}
          {reading ? (
            <Chip size="small" icon={<CircularProgress size={12} />} label="Reading attachments…" />
          ) : (
            <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
              Shift + Enter for a new line{attachmentsEnabled ? " · Paste or drop files" : ""}
            </Typography>
          )}
          <Tooltip title="Chat help and model details">
            <IconButton
              size="small"
              aria-label="Chat help and model details"
              aria-haspopup="dialog"
              aria-expanded={!!helpAnchor}
              onClick={(event) => setHelpAnchor(event.currentTarget)}
            >
              <InfoOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
          {busy ? (
            <Button onClick={onStop} variant="outlined">
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              endIcon={<Send />}
              variant="contained"
              disabled={reading || (!input.trim() && !files.length)}
            >
              Send
            </Button>
          )}
        </Stack>
        <Popover
          open={!!helpAnchor}
          anchorEl={helpAnchor}
          onClose={() => setHelpAnchor(null)}
          anchorOrigin={{ vertical: "top", horizontal: "right" }}
          transformOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Stack
            spacing={1.5}
            role="dialog"
            aria-label="Chat help and model details"
            sx={{ p: 2, width: 320, maxWidth: "85vw" }}
          >
            <Typography variant="subtitle2">About this chat</Typography>
            {modelDetails}
            {attachmentsEnabled && (
              <Typography variant="caption" color="text.secondary">
                Attach PDF, text, CSV, JSON or images, or paste and drop files here. Up to 4 files,
                4 MB each. Images need a local vision model. Files stay in this session; extracted
                text is saved with the chat.
              </Typography>
            )}
            <Button size="small" onClick={() => setHelpAnchor(null)} sx={{ alignSelf: "flex-end" }}>
              Close
            </Button>
          </Stack>
        </Popover>
      </Stack>
    </Paper>
  );
}
