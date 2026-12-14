/** The Settings sidebar, in order. Each one is a page at /settings/<id>. */
export interface SettingsNavItem {
  id: string;
  label: string;
  /** One line under the title on the section's page. */
  blurb: string;
  icon:
    | "appearance"
    | "ticker"
    | "news"
    | "ai"
    | "data"
    | "testing"
    | "politicians"
    | "notify"
    | "phone"
    | "help"
    | "privacy";
  /** The tile color behind the icon, like macOS System Settings. */
  tint: string;
}

export const SETTINGS_NAV: SettingsNavItem[] = [
  {
    id: "appearance",
    label: "Appearance",
    blurb: "Light or dark, accent color, text size and page explanations.",
    icon: "appearance",
    tint: "#0A84FF",
  },
  {
    id: "ticker",
    label: "Price ticker",
    blurb: "Which prices scroll across the top of every page, and how fast.",
    icon: "ticker",
    tint: "#30B0C7",
  },
  {
    id: "news",
    label: "News",
    blurb: "Where news comes from, which stocks get it, and whether the AI reads it.",
    icon: "news",
    tint: "#FF3B30",
  },
  {
    id: "ai",
    label: "Ask AI",
    blurb: "Which local model answers, and how long its answers are.",
    icon: "ai",
    tint: "#AF52DE",
  },
  {
    id: "data",
    label: "Market data",
    blurb: "When prices download each evening, and how far back history goes.",
    icon: "data",
    tint: "#34C759",
  },
  {
    id: "testing",
    label: "Testing defaults",
    blurb: "Starting money, trading costs and the test period for new tests and pots.",
    icon: "testing",
    tint: "#FF9500",
  },
  {
    id: "politicians",
    label: "Politicians",
    blurb: "Checking for new trade reports from members of Congress.",
    icon: "politicians",
    tint: "#5856D6",
  },
  {
    id: "notify",
    label: "Notifications",
    blurb:
      "Send a one-line message to your phone when an alert goes off or a rule says buy or sell.",
    icon: "notify",
    tint: "#FF2D55",
  },
  {
    id: "phone",
    label: "Use on your phone",
    blurb:
      "Open the app on your phone over your home Wi-Fi or Tailscale. Nothing goes on the internet.",
    icon: "phone",
    tint: "#007AFF",
  },
  {
    id: "help",
    label: "Getting started",
    blurb: "Bring back the Start here checklist and folded explanations, and about Strategy Lab.",
    icon: "help",
    tint: "#FFCC00",
  },
  {
    id: "privacy",
    label: "Privacy & storage",
    blurb: "Where your data and keys live, and clearing what the app has saved.",
    icon: "privacy",
    tint: "#8E8E93",
  },
];

export function settingsItem(id: string): SettingsNavItem {
  return SETTINGS_NAV.find((s) => s.id === id) ?? SETTINGS_NAV[0]!;
}
