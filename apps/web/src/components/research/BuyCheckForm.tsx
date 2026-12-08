"use client";

import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StockSearch } from "./StockSearch";

const TICKER = /^\$?[A-Za-z]{1,5}([./][A-Za-z]{1,2})?$/;
const PRESETS = [1000, 5000, 10000];

/** Ticker plus an amount; opens the "Thinking of buying?" check for them. */
export function BuyCheckForm({
  initialSymbol = "",
  initialAmount = 1000,
  autoFocus = false,
}: {
  initialSymbol?: string;
  initialAmount?: number;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState(initialSymbol);
  const [amount, setAmount] = useState(String(initialAmount));
  const [error, setError] = useState<string | null>(null);

  const go = (picked?: string) => {
    const t = (picked ?? text).trim().replace(/^\$/, "");
    if (!TICKER.test(t)) {
      setError("Pick a stock from the list, or type its ticker (like AAPL).");
      return;
    }
    const a = Number(amount.replace(/[$,\s]/g, ""));
    if (!Number.isFinite(a) || a <= 0) {
      setError("Type how many dollars you're thinking of putting in, like 1000.");
      return;
    }
    setError(null);
    const sym = t.toUpperCase().replace("/", ".");
    router.push(`/research/check?symbol=${encodeURIComponent(sym)}&amount=${Math.round(a)}`);
  };

  return (
    <Stack spacing={1.5}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
        <StockSearch
          autoFocus={autoFocus}
          initial={initialSymbol}
          placeholder="Which stock? Ticker or company name"
          onPick={(s) => go(s)}
          onTextChange={setText}
        />
        <TextField
          label="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") go();
          }}
          sx={{ width: { xs: "100%", md: 200 }, flexShrink: 0 }}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
            htmlInput: { inputMode: "decimal", "aria-label": "Amount in dollars" },
          }}
        />
        <Button
          variant="contained"
          onClick={() => go()}
          sx={{ flexShrink: 0, whiteSpace: "nowrap", px: 3 }}
        >
          Check it
        </Button>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Typography variant="caption" color="text.secondary">
          Amount:
        </Typography>
        {PRESETS.map((p) => (
          <Chip
            key={p}
            size="small"
            label={`$${p.toLocaleString("en-US")}`}
            variant={Number(amount) === p ? "filled" : "outlined"}
            onClick={() => setAmount(String(p))}
          />
        ))}
      </Stack>
      {error && (
        <Typography variant="body2" color="error">
          {error}
        </Typography>
      )}
    </Stack>
  );
}
