"use client";

import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import SearchIcon from "@mui/icons-material/Search";
import type { SymbolInfo } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StockLogo } from "../stocks/StockLogo";

const TICKER = /^\$?[A-Za-z]{1,5}([./][A-Za-z]{1,2})?$/;

/**
 * Type a ticker or a company name, pick a match, land on its research page.
 * Pressing Enter on something that looks like a ticker goes straight there.
 */
export function StockSearch({
  size = "small",
  autoFocus = false,
  placeholder = "Look up a stock: ticker or company name",
  width,
  onPick,
  onTextChange,
  initial = "",
  inputId,
  shortcutHint,
}: {
  size?: "small" | "medium";
  autoFocus?: boolean;
  placeholder?: string;
  width?: number | string;
  /** Called with the chosen ticker instead of opening its page. */
  onPick?: (symbol: string) => void;
  /** Called on every keystroke, so a form can use what's typed. */
  onTextChange?: (text: string) => void;
  initial?: string;
  /** An id for the text box, so a keyboard shortcut can focus it. */
  inputId?: string;
  /** A small key hint shown at the right end, such as "⌘K". */
  shortcutHint?: string;
}) {
  const router = useRouter();
  const [input, setInput] = useState(initial);
  const [options, setOptions] = useState<SymbolInfo[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = input.trim();
    if (!q) {
      setOptions([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/symbols?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (res.ok) setOptions(((await res.json()) as { results: SymbolInfo[] }).results);
      } catch {
        // Aborted by the next keystroke.
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [input]);

  const go = (symbol: string) => {
    const sym = symbol.toUpperCase().replace("/", ".");
    setOptions([]);
    if (onPick) {
      setInput(sym);
      onTextChange?.(sym);
      onPick(sym);
      return;
    }
    setInput("");
    router.push(`/stocks/${encodeURIComponent(symbol.toUpperCase().replace("/", "."))}`);
  };

  return (
    <Autocomplete<SymbolInfo, false, false, true>
      freeSolo
      {...(inputId ? { id: inputId } : {})}
      size={size}
      sx={{ width: width ?? "100%" }}
      options={options}
      loading={loading}
      filterOptions={(o) => o}
      inputValue={input}
      onInputChange={(_, v, reason) => {
        if (reason !== "reset") {
          setInput(v);
          onTextChange?.(v);
        }
      }}
      getOptionLabel={(o) => (typeof o === "string" ? o : `${o.symbol} · ${o.name}`)}
      onChange={(_, v) => {
        if (!v) return;
        if (typeof v === "string") {
          const t = v.trim();
          if (TICKER.test(t)) go(t.replace(/^\$/, ""));
          else if (options[0]) go(options[0].symbol);
        } else go(v.symbol);
      }}
      noOptionsText={input.trim() ? "No matches" : "Start typing"}
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <Box component="li" key={key} {...rest} sx={{ gap: 1.5 }}>
            <StockLogo symbol={o.symbol} size={28} />
            <Typography sx={{ fontWeight: 700, minWidth: 56 }}>{o.symbol}</Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap>
                {o.name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {[o.sector, o.exchange].filter(Boolean).join(" · ")}
              </Typography>
            </Box>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-label="Look up a stock"
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
              ...(shortcutHint
                ? {
                    endAdornment: (
                      <Box
                        component="kbd"
                        aria-hidden
                        sx={{
                          fontFamily: "inherit",
                          fontSize: 11,
                          fontWeight: 500,
                          color: "text.secondary",
                          px: 0.75,
                          py: 0.125,
                          borderRadius: 1,
                          border: 1,
                          borderColor: "divider",
                          mr: 0.5,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {shortcutHint}
                      </Box>
                    ),
                  }
                : {}),
            },
          }}
        />
      )}
    />
  );
}
