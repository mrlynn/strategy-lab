import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
// The instrument face for figures (see FIGURE_FONT), served from the app itself.
import "@fontsource/geist-mono/latin-400.css";
import "@fontsource/geist-mono/latin-500.css";
import "@fontsource/geist-mono/latin-600.css";

export const metadata: Metadata = {
  title: "Strategy Lab",
  description: "Define trading rules, backtest them honestly, and keep yourself to them.",
  // Added to a phone's home screen, it opens full screen like an app.
  appleWebApp: { capable: true, title: "Strategy Lab", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // Lets the phone tab bar sit above the iPhone's home bar (env(safe-area-inset-bottom)).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F5F7" },
    { media: "(prefers-color-scheme: dark)", color: "#161618" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The color scheme class is set before React loads, so there's no flash of the wrong mode.
    <html lang="en" suppressHydrationWarning>
      <body>
        <InitColorSchemeScript attribute="class" defaultMode="system" />
        <AppRouterCacheProvider>
          <Providers>{children}</Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
