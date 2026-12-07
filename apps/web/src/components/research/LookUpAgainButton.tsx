"use client";

import Button from "@mui/material/Button";
import { useTransition } from "react";
import { lookUpAgain } from "@/app/stocks/actions";

export function LookUpAgainButton({ symbol }: { symbol: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="outlined" disabled={pending} onClick={() => start(() => lookUpAgain(symbol))}>
      {pending ? "Asking…" : "Try again"}
    </Button>
  );
}
