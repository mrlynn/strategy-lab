"use client";

import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import { useState, useTransition } from "react";
import { addStocks } from "@/app/stocks/actions";

/** Puts one ticker on My stocks, so it gets daily rule signals and a nightly refresh. */
export function AddToMyStocksButton({
  symbol,
  onList,
  size = "medium",
  compact = false,
}: {
  symbol: string;
  onList: boolean;
  size?: "small" | "medium";
  compact?: boolean;
}) {
  const [pending, start] = useTransition();
  const [added, setAdded] = useState(onList);
  const [error, setError] = useState<string | null>(null);
  if (added)
    return (
      <Button size={size} disabled startIcon={<CheckIcon />}>
        {compact ? "On list" : "On My stocks"}
      </Button>
    );
  return (
    <Tooltip title={error ?? `Add ${symbol} to My stocks`}>
      <span>
        <Button
          size={size}
          variant={compact ? "text" : "contained"}
          startIcon={<AddIcon />}
          disabled={pending}
          color={error ? "error" : "primary"}
          onClick={(e) => {
            e.stopPropagation();
            start(async () => {
              const r = await addStocks(symbol);
              if (r.ok) setAdded(true);
              else setError(r.error);
            });
          }}
        >
          {compact ? "Add" : "Add to My stocks"}
        </Button>
      </span>
    </Tooltip>
  );
}
