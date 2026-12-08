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
