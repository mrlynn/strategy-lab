"use client";

import Box from "@mui/material/Box";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { SettingsIcon } from "./SettingsIcon";
import { SETTINGS_NAV } from "./sections";

/** The list of sections: a sidebar on a laptop, a scrolling row on a phone. */
export function SettingsNav({ variant }: { variant: "sidebar" | "row" }) {
  const path = usePathname();
  const active = SETTINGS_NAV.find((s) => path.startsWith(`/settings/${s.id}`))?.id ?? "appearance";
  if (variant === "sidebar")
    return (
      <List component="nav" aria-label="Settings sections" dense sx={{ p: 0 }}>
        {SETTINGS_NAV.map((s) => {
          const on = s.id === active;
          return (
            <ListItemButton
              key={s.id}
              component={NextLink}
              href={`/settings/${s.id}`}
              selected={on}
              aria-current={on ? "page" : undefined}
              sx={{
                gap: 1.25,
                borderRadius: "8px",
                py: 0.75,
                px: 1,
                mb: 0.25,
                "&.Mui-selected, &.Mui-selected:hover": {
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                },
              }}
            >
              <SettingsIcon item={s} size={22} />
              <Typography variant="body2" sx={{ fontWeight: on ? 600 : 500 }}>
                {s.label}
              </Typography>
            </ListItemButton>
          );
        })}
      </List>
    );
  return (
    <Box
      component="nav"
      aria-label="Settings sections"
      sx={{
        display: "flex",
        gap: 1,
        overflowX: "auto",
        pb: 1,
        mx: -2,
        px: 2,
        scrollbarWidth: "none",
      }}
    >
      {SETTINGS_NAV.map((s) => {
        const on = s.id === active;
        return (
          <Box
            key={s.id}
            component={NextLink}
            href={`/settings/${s.id}`}
            aria-current={on ? "page" : undefined}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              flexShrink: 0,
              pl: 0.5,
              pr: 1.25,
              py: 0.5,
              borderRadius: 999,
              textDecoration: "none",
              color: on ? "primary.contrastText" : "text.primary",
              bgcolor: on ? "primary.main" : "background.paper",
              boxShadow: on
                ? "none"
                : "0 0 0 0.5px rgba(var(--mui-palette-text-primaryChannel) / 0.15)",
            }}
          >
            <SettingsIcon item={s} size={20} />
            <Typography variant="body2" sx={{ fontWeight: 500, whiteSpace: "nowrap" }}>
              {s.label}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}
