"use client";

import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { GlobalAssistantProvider } from "./assistant/GlobalAssistant";
import { QuickLookProvider } from "./quicklook/QuickLook";
import { theme } from "@/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  // Canvas charts need concrete palette colors as well as CSS variables.
  return (
    <ThemeProvider theme={theme} defaultMode="system" forceThemeRerender>
      <CssBaseline enableColorScheme />
      <QuickLookProvider>
        <GlobalAssistantProvider>{children}</GlobalAssistantProvider>
      </QuickLookProvider>
    </ThemeProvider>
  );
}
