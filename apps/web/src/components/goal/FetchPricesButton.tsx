"use client";

import Button from "@mui/material/Button";
import { useState, useTransition } from "react";
import { fetchPrices } from "@/app/goal/actions";

/** Queues price downloads for tickers the goal page doesn't have yet. */
export function FetchPricesButton({ symbols }: { symbols: string[] }) {
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  return (
    <Button
      size="small"
      disabled={pending || done}
      onClick={() =>
        startTransition(async () => {
          await fetchPrices(symbols);
          setDone(true);
        })
      }
    >
      {done ? "Downloading… refresh in a minute" : `Download ${symbols.join(" and ")} prices`}
    </Button>
  );
}
