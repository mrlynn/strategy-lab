import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: "dark",
    primary: { main: "#4fc3f7" },
    secondary: { main: "#b39ddb" },
    success: { main: "#66bb6a" },
    error: { main: "#ef5350" },
    background: { default: "#0e1116", paper: "#161b22" },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    h1: { fontSize: "1.75rem", fontWeight: 600 },
    h2: { fontSize: "1.25rem", fontWeight: 600 },
  },
  components: {
    MuiTableCell: {
      styleOverrides: { root: { fontVariantNumeric: "tabular-nums" } },
    },
    MuiCard: { defaultProps: { variant: "outlined" } },
  },
});
