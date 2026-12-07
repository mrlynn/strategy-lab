"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addStocks } from "@/app/stocks/actions";

/** Type tickers, press Add: the worker checks each one and downloads its prices. */
export function AddStocksForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      setMessage(null);
      const r = await addStocks(text);
      if (!r.ok) return setMessage({ kind: "error", text: r.error });
      setText("");
      const parts: string[] = [];
      if (r.queued.length)
        parts.push(`Checking ${r.queued.join(", ")} and downloading prices since 2016.`);
      if (r.alreadyThere.length) parts.push(`Already on the list: ${r.alreadyThere.join(", ")}.`);
      if (r.invalid.length) parts.push(`Skipped (not a ticker): ${r.invalid.join(", ")}.`);
      setMessage({ kind: "info", text: parts.join(" ") });
      router.refresh();
    });

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField
          label="Tickers"
          placeholder="AAPL, MSFT, COST"
          helperText="Separate with commas or spaces. US stocks and ETFs only."
          value={text}
          onChange={(e) => setText(e.target.value)}
          size="small"
          sx={{ flex: 1 }}
          autoFocus
        />
        <Button type="submit" variant="contained" disabled={pending || !text.trim()}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </Stack>
      {message && <Alert severity={message.kind}>{message.text}</Alert>}
    </Stack>
  );
}
