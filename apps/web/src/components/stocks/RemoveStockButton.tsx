"use client";

import Button from "@mui/material/Button";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { removeStock } from "@/app/stocks/actions";

export function RemoveStockButton({ symbol }: { symbol: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="small"
      color="inherit"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await removeStock(symbol);
          router.refresh();
        })
      }
    >
      Remove
    </Button>
  );
}
