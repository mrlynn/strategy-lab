"use client";

import ExpandMore from "@mui/icons-material/ExpandMore";
import Button from "@mui/material/Button";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export interface ExploreItem {
  href: string;
  label: string;
  hint: string;
}

/** The advanced pages, grouped so the beginner path stays uncluttered. */
export function ExploreMenu({ items }: { items: ExploreItem[] }) {
  const pathname = usePathname();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const active = items.some((i) => pathname.startsWith(i.href));
  return (
    <>
      <Button
        color={active ? "primary" : "inherit"}
        endIcon={<ExpandMore />}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={anchor ? "true" : undefined}
      >
        Explore
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {items.map((i) => (
          <MenuItem
            key={i.href}
            component={NextLink}
            href={i.href}
            selected={pathname.startsWith(i.href)}
            onClick={() => setAnchor(null)}
            sx={{ maxWidth: 360, whiteSpace: "normal" }}
          >
            <ListItemText primary={i.label} secondary={i.hint} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
