"use client";

import Button, { type ButtonProps } from "@mui/material/Button";
import Chip, { type ChipProps } from "@mui/material/Chip";
import CardActionArea, { type CardActionAreaProps } from "@mui/material/CardActionArea";
import Link, { type LinkProps } from "@mui/material/Link";
import NextLink from "next/link";

/**
 * MUI components rendered as Next.js links. Server components can't pass
 * `component={NextLink}` themselves (functions don't cross to the client), so
 * they use these instead.
 */

export function LinkButton(props: Omit<ButtonProps, "href"> & { href: string }) {
  return <Button component={NextLink} {...props} />;
}

export function TextLink(props: Omit<LinkProps, "href"> & { href: string }) {
  return <Link component={NextLink} {...props} />;
}

export function CardLink(props: Omit<CardActionAreaProps, "href"> & { href: string }) {
  return <CardActionArea component={NextLink} {...props} />;
}

export function ChipLink({
  href,
  ...props
}: Pick<ChipProps, "label" | "color" | "variant" | "size"> & { href: string }) {
  return <Chip {...props} clickable component={NextLink} href={href} />;
}

/**
 * A ticker as a link to its stock page. A plain click opens the quick-look
 * panel over the current page; Cmd/Ctrl-click or middle-click opens the full
 * page in a new tab. It doesn't pass the click on to a clickable row around it.
 */
export function TickerLink({
  symbol,
  children,
  ...props
}: Omit<LinkProps, "href"> & { symbol: string }) {
  return (
    <Link
      component={NextLink}
      href={`/stocks/${encodeURIComponent(symbol.toUpperCase())}`}
      prefetch={false}
      color="inherit"
      underline="hover"
      onClick={(e: React.MouseEvent) => e.stopPropagation()}
      {...props}
    >
      {children ?? symbol}
    </Link>
  );
}
