"use client";

import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import SearchIcon from "@mui/icons-material/Search";
import type { Chamber, Party } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CHAMBER_LABEL, placeLabel } from "@/lib/politician-filters";
import { PartyBadge, PersonAvatar } from "./PersonBits";

type Option =
  | {
      kind: "person";
      memberKey: string;
      memberName: string;
      chamber: Chamber;
      state?: string;
      party?: Party;
      photoId?: string;
      trades: number;
    }
  | { kind: "stock"; symbol: string; assetName: string; trades: number; people: number };

interface Suggestions {
  people: Omit<Extract<Option, { kind: "person" }>, "kind">[];
  stocks: Omit<Extract<Option, { kind: "stock" }>, "kind">[];
}

/**
 * The one search box: filters as you type (after a short pause), suggests
 * people and stocks underneath, and "/" jumps to it from anywhere on the page.
 */
export function PoliticianSearch({
  value,
  onSearch,
  suggest = true,
  placeholder = "Search people, tickers or companies",
}: {
  /** The search currently applied. */
  value: string;
  /** Apply a search. */
  onSearch: (q: string) => void;
  /** Offer people and stocks while typing. */
  suggest?: boolean;
  placeholder?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(value);
  const [options, setOptions] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const applied = useRef(value);

  // Follow the URL when it changes from outside (Clear all, back button).
  useEffect(() => {
    if (value !== applied.current) {
      applied.current = value;
      setText(value);
    }
  }, [value]);

  // Filter as you type, after a short pause.
  useEffect(() => {
    const q = text.trim();
    if (q === applied.current) return;
    const t = setTimeout(() => {
      applied.current = q;
      onSearch(q);
    }, 300);
    return () => clearTimeout(t);
  }, [text, onSearch]);

  // Suggestions.
  useEffect(() => {
    const q = text.trim();
    if (!suggest || !q) {
      setOptions([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/politicians/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (res.ok) {
          const s = (await res.json()) as Suggestions;
          setOptions([
            ...s.people.map((p) => ({ kind: "person" as const, ...p })),
            ...s.stocks.map((p) => ({ kind: "stock" as const, ...p })),
          ]);
        }
      } catch {
        // Aborted by the next keystroke.
      } finally {
        setLoading(false);
      }
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text, suggest]);

  // "/" focuses the search, like many Mac apps and websites.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const applyNow = (q: string) => {
    applied.current = q;
    setText(q);
    setOptions([]);
    onSearch(q);
  };

  return (
    <Autocomplete<Option, false, false, true>
      freeSolo
      fullWidth
      options={options}
      loading={loading}
      filterOptions={(o) => o}
      groupBy={(o) => (o.kind === "person" ? "People" : "Stocks")}
      inputValue={text}
      onInputChange={(_, v, reason) => {
        if (reason === "input" || reason === "clear") setText(v);
      }}
      getOptionLabel={(o) =>
        typeof o === "string" ? o : o.kind === "person" ? o.memberName : o.symbol
      }
      onChange={(_, v) => {
        if (v == null) return;
        if (typeof v === "string") applyNow(v.trim());
        else if (v.kind === "person") {
          setOptions([]);
          router.push(`/politicians/${v.memberKey}`);
        } else applyNow(v.symbol);
      }}
      {...(suggest ? {} : { open: false })}
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return o.kind === "person" ? (
          <Box component="li" key={key} {...rest} sx={{ gap: 1.5 }}>
            <PersonAvatar name={o.memberName} party={o.party} photoId={o.photoId} size={28} />
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                {o.memberName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {CHAMBER_LABEL[o.chamber]} {placeLabel(o.chamber, o.state)} · {o.trades}{" "}
                {o.trades === 1 ? "trade" : "trades"}
              </Typography>
            </Box>
            <PartyBadge party={o.party} />
          </Box>
        ) : (
          <Box component="li" key={key} {...rest} sx={{ gap: 1.5 }}>
            <Typography sx={{ fontWeight: 700, minWidth: 56 }}>{o.symbol}</Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap>
                {o.assetName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {o.trades} {o.trades === 1 ? "trade" : "trades"} by {o.people}{" "}
                {o.people === 1 ? "person" : "people"}
              </Typography>
            </Box>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          inputRef={inputRef}
          placeholder={placeholder}
          aria-label={placeholder}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              sx: { fontSize: "1.05rem", py: 0.5 },
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: (
                <>
                  {!text && (
                    <Typography
                      component="kbd"
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        border: 1,
                        borderColor: "divider",
                        borderRadius: 1,
                        px: 0.75,
                        mr: 1,
                        fontFamily: "inherit",
                      }}
                    >
                      /
                    </Typography>
                  )}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}
