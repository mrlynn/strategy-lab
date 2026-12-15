"use client";

import AutoGraph from "@mui/icons-material/AutoGraphRounded";
import CandlestickChart from "@mui/icons-material/CandlestickChartOutlined";
import Radar from "@mui/icons-material/RadarRounded";
import Balance from "@mui/icons-material/BalanceRounded";
import CardGiftcard from "@mui/icons-material/CardGiftcardOutlined";
import CompareArrows from "@mui/icons-material/CompareArrowsRounded";
import DarkMode from "@mui/icons-material/DarkModeOutlined";
import Dns from "@mui/icons-material/DnsOutlined";
import Explore from "@mui/icons-material/ExploreOutlined";
import FavoriteBorder from "@mui/icons-material/FavoriteBorderRounded";
import Insights from "@mui/icons-material/InsightsRounded";
import FactCheck from "@mui/icons-material/FactCheckOutlined";
import History from "@mui/icons-material/HistoryRounded";
import Lightbulb from "@mui/icons-material/LightbulbOutlined";
import GridOn from "@mui/icons-material/GridOnOutlined";
import LightMode from "@mui/icons-material/LightModeOutlined";
import Logout from "@mui/icons-material/LogoutRounded";
import Menu from "@mui/icons-material/MenuRounded";
import MenuBook from "@mui/icons-material/MenuBookOutlined";
import Newspaper from "@mui/icons-material/NewspaperRounded";
import Bedtime from "@mui/icons-material/BedtimeOutlined";
import Notifications from "@mui/icons-material/NotificationsNoneRounded";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWalletOutlined";
import ReceiptLong from "@mui/icons-material/ReceiptLongOutlined";
import Savings from "@mui/icons-material/SavingsOutlined";
import Science from "@mui/icons-material/ScienceOutlined";
import Search from "@mui/icons-material/SearchRounded";
import Settings from "@mui/icons-material/SettingsOutlined";
import SettingsBrightness from "@mui/icons-material/SettingsBrightnessOutlined";
import AutoAwesome from "@mui/icons-material/AutoAwesomeOutlined";
import Today from "@mui/icons-material/TodayOutlined";
import Flag from "@mui/icons-material/FlagOutlined";
import TuneRounded from "@mui/icons-material/TuneRounded";
import ViewList from "@mui/icons-material/ViewListRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import { useColorScheme } from "@mui/material/styles";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SUPPORT_URL } from "@/lib/support";
import { SIDEBAR_WIDTH } from "@/theme";
import { AlertToaster } from "../live/AlertToaster";
import { StockSearch } from "../research/StockSearch";
import { openGlobalAssistant, useGlobalAssistant } from "../assistant/GlobalAssistant";
import { brandGradient } from "../brand/brand";
import { BrandHairline } from "../brand/BrandRule";
import { LAB_MARK_HOVER } from "../brand/LabMark";
import { PageWatermark } from "../brand/PageWatermark";
import { AppMark } from "./AppMark";
import { PhoneTabBar } from "./PhoneTabBar";
import {
  FOOTER_ITEMS,
  NAV_GROUPS,
  START_ITEM,
  activeHref,
  type NavIcon,
  type NavItem,
} from "./nav-items";

const ICONS: Record<NavIcon, React.ElementType> = {
  start: Explore,
  market: Insights,
  overnight: Bedtime,
  today: Today,
  goal: Flag,
  news: Newspaper,
  pots: Savings,
  watchlist: Notifications,
  desk: CandlestickChart,
  scanner: Radar,
  holdings: AccountBalanceWallet,
  taxes: ReceiptLong,
  awards: CardGiftcard,
  stocks: ViewList,
  research: Search,
  check: FactCheck,
  compare: CompareArrows,
  politicians: Balance,
  assistant: AutoAwesome,
  lab: Science,
  ideas: Lightbulb,
  grids: GridOn,
  strategies: TuneRounded,
  runs: History,
  glossary: MenuBook,
  settings: Settings,
  system: Dns,
};

const SEARCH_ID = "sidebar-stock-search";

const ALL_ITEMS: NavItem[] = [START_ITEM, ...NAV_GROUPS.flatMap((g) => g.items), ...FOOTER_ITEMS];

export interface AppFrameProps {
  onboarding: { finished: boolean; doneCount: number; total: number };
  userName: string | null;
  signOutAction: () => Promise<void>;
  ticker: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The window every page sits in: a translucent sidebar of grouped pages on the
 * left (a slide-out drawer on small screens), the price ticker along the top,
 * and the page itself across the full width of the window.
 */
export function AppFrame({ onboarding, userName, signOutAction, ticker, children }: AppFrameProps) {
  useGlobalAssistant();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Close the drawer after navigating on a phone-sized screen.
  useEffect(() => setOpen(false), [pathname]);

  // ⌘K (Ctrl+K elsewhere) jumps to stock search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      e.preventDefault();
      const visible = [
        ...document.querySelectorAll<HTMLInputElement>(`#${SEARCH_ID}, #${SEARCH_ID}-drawer`),
      ].find((el) => el.offsetParent !== null);
      if (visible) visible.focus();
      else {
        setOpen(true);
        setTimeout(() => document.getElementById(`${SEARCH_ID}-drawer`)?.focus(), 250);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sidebar = (inDrawer: boolean) => (
    <Sidebar
      pathname={pathname}
      onboarding={onboarding}
      userName={userName}
      signOutAction={signOutAction}
      searchId={inDrawer ? `${SEARCH_ID}-drawer` : SEARCH_ID}
    />
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <Box
        component="nav"
        aria-label="Main"
        sx={{
          width: { md: SIDEBAR_WIDTH },
          flexShrink: 0,
          display: { xs: "none", md: "block" },
        }}
      >
        <Box
          sx={(t) => ({
            position: "fixed",
            top: 0,
            bottom: 0,
            width: SIDEBAR_WIDTH,
            borderRight: `1px solid ${t.vars!.palette.divider}`,
            // A frosted "material": the page tints it slightly, like a macOS sidebar.
            bgcolor: "rgba(236, 236, 240, 0.72)",
            backdropFilter: "saturate(180%) blur(24px)",
            ...t.applyStyles("dark", { bgcolor: "rgba(30, 30, 33, 0.72)" }),
          })}
        >
          {sidebar(false)}
        </Box>
      </Box>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        sx={{ display: { xs: "block", md: "none" } }}
        slotProps={{ paper: { sx: { width: 280, bgcolor: "background.default" } } }}
      >
        {sidebar(true)}
      </Drawer>

      <BrandHairline />
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          position: "relative",
        }}
      >
        <PageWatermark />
        {/* Small screens: a slim bar with the menu button. */}
        <Box
          sx={(t) => ({
            display: { xs: "flex", md: "none" },
            alignItems: "center",
            gap: 1,
            px: 1,
            height: 52,
            position: "sticky",
            top: 0,
            zIndex: t.zIndex.appBar,
            borderBottom: `1px solid ${t.vars!.palette.divider}`,
            bgcolor: "rgba(245, 245, 247, 0.8)",
            backdropFilter: "saturate(180%) blur(20px)",
            ...t.applyStyles("dark", { bgcolor: "rgba(22, 22, 24, 0.8)" }),
          })}
        >
          <IconButton aria-label="Open the menu" onClick={() => setOpen(true)}>
            <Menu />
          </IconButton>
          <Brand />
          <IconButton
            aria-label="Ask AI"
            onClick={openGlobalAssistant}
            sx={{ ml: "auto", color: "primary.main" }}
          >
            <AutoAwesome />
          </IconButton>
        </Box>
        {ticker}
        <Box
          id="assistant-page-content"
          sx={{
            width: "100%",
            // Above the page watermark.
            position: "relative",
            zIndex: 1,
            // Every page uses the whole window, like the Trading desk. Long
            // paragraphs stay readable because the theme caps their line
            // length (see MuiTypography in theme.ts); tables, charts and
            // grids take the rest of the room.
            px: { xs: 2, sm: 3, md: 4 },
            pt: { xs: 2.5, md: 4 },
            // Room for the phone tab bar on small screens.
            pb: { xs: "calc(96px + env(safe-area-inset-bottom))", md: 10 },
          }}
        >
          {children}
          <BrandFooter />
        </Box>
        <AlertToaster />
        <PhoneTabBar pathname={pathname} />
      </Box>
    </Box>
  );
}

/** A quiet sign-off at the foot of every page: whose work this is, and what it is not. */
function BrandFooter() {
  return (
    <Stack
      component="footer"
      direction="row"
      sx={{
        mt: 8,
        pt: 2.5,
        gap: 1.25,
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "wrap",
        color: "text.secondary",
        borderTop: "1px solid var(--mui-palette-divider)",
        "@media print": { display: "none" },
      }}
    >
      <Box sx={{ opacity: 0.85, display: "flex" }}>
        <AppMark size={16} />
      </Box>
      <Typography variant="caption" sx={{ fontWeight: 600, color: "text.primary" }}>
        Strategy Lab
      </Typography>
      <Typography variant="caption">
        Runs on your own computer · For learning, not financial advice
      </Typography>
    </Stack>
  );
}

function Brand() {
  return (
    <Box
      component={NextLink}
      href="/"
      className={LAB_MARK_HOVER}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        color: "text.primary",
        textDecoration: "none",
        borderRadius: 2,
      }}
    >
      <AppMark hover />
      <Typography sx={{ fontWeight: 700, fontSize: 16, letterSpacing: "-0.01em" }}>
        Strategy Lab
      </Typography>
    </Box>
  );
}

function Sidebar({
  pathname,
  onboarding,
  userName,
  signOutAction,
  searchId,
}: Omit<AppFrameProps, "ticker" | "children"> & { pathname: string; searchId: string }) {
  const active = activeHref(pathname, ALL_ITEMS);
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.userAgent)), []);
  return (
    <Stack sx={{ height: "100%" }}>
      <Box sx={{ px: 2, pt: 2.25, pb: 1.5 }}>
        <Brand />
      </Box>
      <Box sx={{ px: 1.5, pb: 1 }}>
        <StockSearch
          size="small"
          width="100%"
          placeholder="Look up a stock"
          inputId={searchId}
          shortcutHint={mac ? "⌘K" : "Ctrl K"}
        />
      </Box>
      <Box sx={{ flex: 1, overflowY: "auto", px: 1, pb: 1 }}>
        {!onboarding.finished ? (
          <StartHereCard
            active={active === START_ITEM.href}
            done={onboarding.doneCount}
            total={onboarding.total}
          />
        ) : null}
        {NAV_GROUPS.map((g) => (
          <Box key={g.title} component="section" aria-label={g.title} sx={{ mt: 1.5 }}>
            <Typography
              variant="caption"
              component="h2"
              sx={{ display: "block", px: 1.25, pb: 0.5, color: "text.secondary", fontWeight: 600 }}
            >
              {g.title}
            </Typography>
            {g.items.map((item) => (
              <NavRow key={item.href} item={item} active={active === item.href} />
            ))}
          </Box>
        ))}
        <Box component="section" aria-label="Help and settings" sx={{ mt: 1.5 }}>
          <Typography
            variant="caption"
            component="h2"
            sx={{ display: "block", px: 1.25, pb: 0.5, color: "text.secondary", fontWeight: 600 }}
          >
            Help & settings
          </Typography>
          {onboarding.finished && <NavRow item={START_ITEM} active={active === START_ITEM.href} />}
          {FOOTER_ITEMS.map((item) => (
            <NavRow key={item.href} item={item} active={active === item.href} />
          ))}
          <SupportRow />
        </Box>
      </Box>
      <Box sx={(t) => ({ borderTop: `1px solid ${t.vars!.palette.divider}`, p: 1.5 })}>
        <ModeSwitch />
        {userName != null && (
          <Stack direction="row" sx={{ alignItems: "center", mt: 1.25, pl: 0.5, gap: 1 }}>
            <Box
              aria-hidden
              sx={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                bgcolor: "action.selected",
                color: "primary.main",
                display: "grid",
                placeItems: "center",
                fontSize: 13,
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              {userName.slice(0, 1).toUpperCase()}
            </Box>
            <Typography variant="body2" noWrap sx={{ flex: 1, fontWeight: 500 }}>
              {userName}
            </Typography>
            <form action={signOutAction}>
              <Tooltip title="Sign out">
                <IconButton type="submit" size="small" aria-label="Sign out">
                  <Logout fontSize="small" />
                </IconButton>
              </Tooltip>
            </form>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

function NavRow({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = ICONS[item.icon];
  return (
    <Tooltip title={item.hint} placement="right" enterDelay={700} enterNextDelay={700}>
      <ButtonBase
        component={NextLink}
        href={item.href}
        aria-current={active ? "page" : undefined}
        sx={(t) => ({
          width: "100%",
          justifyContent: "flex-start",
          gap: 1.25,
          px: 1.25,
          py: 0.625,
          my: "1px",
          borderRadius: "8px",
          position: "relative",
          // The page you're on gets a small bar in the brand's colors.
          ...(active && {
            "&::before": {
              content: '""',
              position: "absolute",
              left: 0,
              top: 7,
              bottom: 7,
              width: 3,
              borderRadius: 3,
              backgroundImage: brandGradient("180deg"),
              ...t.applyStyles("dark", { backgroundImage: brandGradient("180deg", true) }),
            },
          }),
          fontSize: 14,
          fontWeight: active ? 600 : 500,
          color: active ? t.vars!.palette.primary.main : t.vars!.palette.text.primary,
          bgcolor: active ? t.vars!.palette.action.selected : "transparent",
          transition: "background-color 120ms",
          "&:hover": {
            bgcolor: active ? t.vars!.palette.action.selected : t.vars!.palette.action.hover,
          },
          "&.Mui-focusVisible": {
            outline: `3px solid rgba(${t.vars!.palette.primary.mainChannel} / 0.5)`,
          },
          "& .nav-icon": {
            fontSize: 19,
            color: active ? t.vars!.palette.primary.main : t.vars!.palette.text.secondary,
          },
        })}
      >
        <Icon className="nav-icon" />
        <span>{item.label}</span>
      </ButtonBase>
    </Tooltip>
  );
}

/** A quiet way to chip in: one muted row that opens the sponsor page outside the app. */
function SupportRow() {
  return (
    <Tooltip
      title="Strategy Lab is free. If it helps you, you can chip in."
      placement="right"
      enterDelay={700}
      enterNextDelay={700}
    >
      <ButtonBase
        component="a"
        href={SUPPORT_URL}
        target="_blank"
        rel="noopener"
        sx={(t) => ({
          width: "100%",
          justifyContent: "flex-start",
          gap: 1.25,
          px: 1.25,
          py: 0.625,
          my: "1px",
          borderRadius: "8px",
          fontSize: 14,
          fontWeight: 500,
          color: t.vars!.palette.text.secondary,
          transition: "background-color 120ms, color 120ms",
          "&:hover": { bgcolor: t.vars!.palette.action.hover, color: t.vars!.palette.text.primary },
          "&:hover .nav-icon": { color: "#FF2D55" },
          "&.Mui-focusVisible": {
            outline: `3px solid rgba(${t.vars!.palette.primary.mainChannel} / 0.5)`,
          },
          "& .nav-icon": { fontSize: 19, color: t.vars!.palette.text.secondary },
        })}
      >
        <FavoriteBorder className="nav-icon" />
        <span>Support Strategy Lab</span>
      </ButtonBase>
    </Tooltip>
  );
}

/** A beginner's way in, kept at the top of the sidebar until the guide is done. */
function StartHereCard({ active, done, total }: { active: boolean; done: number; total: number }) {
  return (
    <ButtonBase
      component={NextLink}
      href="/start"
      aria-current={active ? "page" : undefined}
      sx={(t) => ({
        display: "block",
        width: "100%",
        textAlign: "left",
        mt: 0.5,
        p: 1.5,
        borderRadius: "12px",
        bgcolor: active ? t.vars!.palette.action.selected : t.vars!.palette.background.paper,
        boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
        outline: active ? `1.5px solid ${t.vars!.palette.primary.main}` : "none",
        "&:hover": { bgcolor: t.vars!.palette.action.selected },
        "&.Mui-focusVisible": {
          outline: `3px solid rgba(${t.vars!.palette.primary.mainChannel} / 0.5)`,
        },
      })}
    >
      <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
        <AutoGraph sx={{ fontSize: 20, color: "primary.main" }} />
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Start here</Typography>
        <Typography variant="caption" sx={{ ml: "auto", color: "text.secondary" }}>
          {done} of {total}
        </Typography>
      </Stack>
      <Typography variant="caption" component="p" sx={{ color: "text.secondary", mt: 0.5 }}>
        Four short steps to set the lab up.
      </Typography>
      <LinearProgress
        variant="determinate"
        value={(100 * done) / Math.max(1, total)}
        aria-label={`${done} of ${total} steps done`}
        sx={{ mt: 1, height: 4 }}
      />
    </ButtonBase>
  );
}

/** System / Light / Dark, like the Appearance setting on a Mac. */
function ModeSwitch() {
  const { mode, setMode } = useColorScheme();
  // The saved choice is only known in the browser, so render a stable control first.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const value = mounted ? (mode ?? "system") : null;
  return (
    <ToggleButtonGroup
      value={value}
      exclusive
      fullWidth
      size="small"
      aria-label="Appearance"
      onChange={(_, v) => v && setMode(v)}
      sx={(t) => ({
        p: "2px",
        gap: "2px",
        borderRadius: "9px",
        bgcolor: t.vars!.palette.action.hover,
        "& .MuiToggleButton-root": {
          border: 0,
          borderRadius: "7px !important",
          py: 0.4,
          color: t.vars!.palette.text.secondary,
          "&.Mui-selected": {
            color: t.vars!.palette.text.primary,
            bgcolor: t.vars!.palette.background.paper,
            boxShadow: "0 1px 3px rgba(0,0,0,0.12)",
          },
        },
      })}
    >
      <ToggleButton value="system" aria-label="Match my computer">
        <Tooltip title="Match my computer">
          <SettingsBrightness sx={{ fontSize: 17 }} />
        </Tooltip>
      </ToggleButton>
      <ToggleButton value="light" aria-label="Light">
        <Tooltip title="Light">
          <LightMode sx={{ fontSize: 17 }} />
        </Tooltip>
      </ToggleButton>
      <ToggleButton value="dark" aria-label="Dark">
        <Tooltip title="Dark">
          <DarkMode sx={{ fontSize: 17 }} />
        </Tooltip>
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
