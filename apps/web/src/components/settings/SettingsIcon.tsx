import AccountBalance from "@mui/icons-material/AccountBalanceRounded";
import AutoAwesome from "@mui/icons-material/AutoAwesomeRounded";
import Palette from "@mui/icons-material/PaletteRounded";
import Lock from "@mui/icons-material/LockRounded";
import Newspaper from "@mui/icons-material/NewspaperRounded";
import School from "@mui/icons-material/SchoolRounded";
import Science from "@mui/icons-material/ScienceRounded";
import ShowChart from "@mui/icons-material/ShowChartRounded";
import CloudDownload from "@mui/icons-material/CloudDownloadRounded";
import NotificationsActive from "@mui/icons-material/NotificationsActiveRounded";
import PhoneIphone from "@mui/icons-material/PhoneIphoneRounded";
import Box from "@mui/material/Box";
import type { SettingsNavItem } from "./sections";

const ICONS = {
  appearance: Palette,
  ticker: ShowChart,
  news: Newspaper,
  ai: AutoAwesome,
  data: CloudDownload,
  testing: Science,
  politicians: AccountBalance,
  notify: NotificationsActive,
  phone: PhoneIphone,
  help: School,
  privacy: Lock,
} as const;

/** A white glyph on a colored rounded square, like the icons in macOS System Settings. */
export function SettingsIcon({ item, size = 26 }: { item: SettingsNavItem; size?: number }) {
  const Icon = ICONS[item.icon];
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: `${Math.round(size * 0.27)}px`,
        bgcolor: item.tint,
        color: item.icon === "help" ? "#1D1D1F" : "#FFFFFF",
        display: "grid",
        placeItems: "center",
        boxShadow: "inset 0 0 0 0.5px rgba(0 0 0 / 0.12)",
      }}
    >
      <Icon sx={{ fontSize: Math.round(size * 0.66) }} />
    </Box>
  );
}
