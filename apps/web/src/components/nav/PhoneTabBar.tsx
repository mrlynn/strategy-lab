"use client";

import Insights from "@mui/icons-material/InsightsRounded";
import Notifications from "@mui/icons-material/NotificationsNoneRounded";
import NotificationsActive from "@mui/icons-material/NotificationsActiveOutlined";
import Savings from "@mui/icons-material/SavingsOutlined";
import Today from "@mui/icons-material/TodayOutlined";
import BottomNavigation from "@mui/material/BottomNavigation";
import BottomNavigationAction from "@mui/material/BottomNavigationAction";
import Box from "@mui/material/Box";
import NextLink from "next/link";
import { PHONE_TABS, phoneTab } from "./nav-items";

const ICONS = {
  "/market": Insights,
  "/today": Today,
  "/pots": Savings,
  "/alerts": NotificationsActive,
  "/watchlist": Notifications,
} as const;

/**
 * The phone's tab bar: the five pages you'd check from a phone, one thumb-tap
 * away, like an iPhone app. Only on small screens; the full menu stays behind
 * the menu button at the top.
 */
export function PhoneTabBar({ pathname }: { pathname: string }) {
  const value = phoneTab(pathname);
  return (
    <Box
      component="nav"
      aria-label="Phone tabs"
      sx={(t) => ({
        display: { xs: "block", md: "none" },
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: t.zIndex.appBar,
        borderTop: `1px solid ${t.vars!.palette.divider}`,
        bgcolor: "rgba(245, 245, 247, 0.86)",
        backdropFilter: "saturate(180%) blur(20px)",
        pb: "env(safe-area-inset-bottom)",
        "@media print": { display: "none" },
        ...t.applyStyles("dark", { bgcolor: "rgba(22, 22, 24, 0.86)" }),
      })}
    >
      <BottomNavigation
        showLabels
        value={value ?? false}
        sx={{ bgcolor: "transparent", height: 60 }}
      >
        {PHONE_TABS.map((tab) => {
          const Icon = ICONS[tab.href];
          return (
            <BottomNavigationAction
              key={tab.href}
              value={tab.href}
              label={tab.label}
              icon={<Icon />}
              component={NextLink}
              href={tab.href}
              sx={{
                minWidth: 0,
                px: 0.5,
                "& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected":
                  { fontSize: 11, fontWeight: 600 },
              }}
            />
          );
        })}
      </BottomNavigation>
    </Box>
  );
}
