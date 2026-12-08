"use client";

import Button from "@mui/material/Button";
import NextLink from "next/link";
import { usePathname } from "next/navigation";

export function NavButton({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Button
      component={NextLink}
      href={href}
      color={active ? "primary" : "inherit"}
      sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
    >
      {children}
    </Button>
  );
}
