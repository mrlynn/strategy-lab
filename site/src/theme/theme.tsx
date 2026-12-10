"use client";
import { createTheme } from "@mui/material/styles";
import NextLink from "next/link";
import { forwardRef } from "react";

const LinkBehavior = forwardRef<HTMLAnchorElement, React.ComponentProps<typeof NextLink>>(
  function LinkBehavior(props, ref) {
    return <NextLink ref={ref} prefetch={false} {...props} />;
  },
);

const font = [
  "-apple-system",
  "BlinkMacSystemFont",
  '"SF Pro Text"',
  '"Segoe UI"',
  "Roboto",
  '"Helvetica Neue"',
  "Arial",
  "sans-serif",
].join(",");

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "media" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#0071e3" },
        success: { main: "#248a3d" },
        error: { main: "#d70015" },
        background: { default: "#f5f5f7", paper: "#ffffff" },
        text: { primary: "#1d1d1f", secondary: "#6e6e73" },
        divider: "rgba(0,0,0,0.08)",
      },
    },
    dark: {
      palette: {
        primary: { main: "#2997ff" },
        success: { main: "#30d158" },
        error: { main: "#ff453a" },
        background: { default: "#000000", paper: "#1c1c1e" },
        text: { primary: "#f5f5f7", secondary: "#a1a1a6" },
        divider: "rgba(255,255,255,0.12)",
      },
    },
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: font,
    h1: {
      fontSize: "clamp(2.2rem, 5vw, 3.5rem)",
      fontWeight: 700,
      letterSpacing: "-0.03em",
      lineHeight: 1.05,
    },
    h2: {
      fontSize: "clamp(1.6rem, 3vw, 2.2rem)",
      fontWeight: 700,
      letterSpacing: "-0.02em",
      lineHeight: 1.1,
    },
    h3: { fontSize: "1.35rem", fontWeight: 650, letterSpacing: "-0.015em" },
    h4: { fontSize: "1.1rem", fontWeight: 650, letterSpacing: "-0.01em" },
    subtitle1: { fontSize: "clamp(1rem, 2.2vw, 1.15rem)", lineHeight: 1.45 },
    body2: { lineHeight: 1.5 },
    button: { textTransform: "none", fontWeight: 600 },
    overline: { fontWeight: 600, letterSpacing: "0.06em" },
  },
  components: {
    MuiLink: { defaultProps: { component: LinkBehavior, underline: "hover" } },
    MuiButtonBase: { defaultProps: { LinkComponent: LinkBehavior } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: ({ theme }) => ({
          border: `1px solid ${theme.vars.palette.divider}`,
          backgroundImage: "none",
        }),
      },
    },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 600 }, sizeSmall: { height: 22, fontSize: "0.72rem" } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: ({ theme }) => ({ borderColor: theme.vars.palette.divider, padding: "10px 12px" }),
        head: ({ theme }) => ({
          fontSize: "0.72rem",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: theme.vars.palette.text.secondary,
          whiteSpace: "nowrap",
        }),
      },
    },
    MuiTooltip: { defaultProps: { arrow: true, enterTouchDelay: 0 } },
  },
});
