"use client";

import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { GlobalAssistantProvider } from "./assistant/GlobalAssistant";
import { theme } from "@/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline enableColorScheme />
      <GlobalAssistantProvider>{children}</GlobalAssistantProvider>
    </ThemeProvider>
  );
}
