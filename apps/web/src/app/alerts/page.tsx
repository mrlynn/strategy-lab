import NotificationsActive from "@mui/icons-material/NotificationsActiveRounded";
import TrendingUp from "@mui/icons-material/TrendingUpRounded";
import Today from "@mui/icons-material/TodayRounded";
import WarningAmber from "@mui/icons-material/WarningAmberRounded";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { listAlerts, recentAlertEvents, type AlertEventDoc } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { CardLink, LinkButton, TextLink } from "@/components/links";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const KINDS: Record<
  AlertEventDoc["kind"],
  { label: string; Icon: React.ElementType; color: string }
> = {
  alert: { label: "Price alert", Icon: NotificationsActive, color: "warning.main" },
  rule: { label: "Heads-up", Icon: TrendingUp, color: "info.main" },
  signal: { label: "Rule signal", Icon: Today, color: "primary.main" },
  "loss-limit": { label: "Loss limit", Icon: WarningAmber, color: "error.main" },
};

function when(d: Date, now: Date): string {
  const sameDay = d.toDateString() === now.toDateString();
  return d.toLocaleString("en-US", {
    ...(sameDay ? {} : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Everything that has gone off lately, newest first, in one column that reads
 * well on a phone: the page a phone message's link opens.
 */
export default async function AlertsPage() {
  const db = getDb();
  const [events, alerts] = await Promise.all([recentAlertEvents(db, 40), listAlerts(db)]);
  const waiting = alerts.filter((a) => a.status === "active").length;
  const now = new Date();

  return (
    <AppShell>
      <Stack spacing={3} sx={{ maxWidth: 760 }}>
        <PageHeader
          title="Alerts"
          subtitle="What went off lately: your price alerts, your rules' signals, and the daily loss limit."
          actions={
            <LinkButton href="/watchlist" variant="outlined">
              {waiting ? `${waiting} alerts waiting` : "Set an alert"}
            </LinkButton>
          }
        />
        {events.length === 0 ? (
          <Card>
            <EmptyState scene="search" title="Nothing has gone off yet">
              Set a price alert on any stock&apos;s page, or follow a rule on the{" "}
              <TextLink href="/today">Today</TextLink> page. Want them on your phone too? Turn on{" "}
              <TextLink href="/settings/notify">Notifications</TextLink>.
            </EmptyState>
          </Card>
        ) : (
          <Stack spacing={1.25} component="ol" sx={{ listStyle: "none", p: 0, m: 0 }}>
            {events.map((e) => {
              const k = KINDS[e.kind] ?? KINDS.alert;
              const body = (
                <Stack direction="row" spacing={1.5} sx={{ p: 2, alignItems: "flex-start" }}>
                  <Box sx={{ color: k.color, pt: 0.25, display: "flex" }}>
                    <k.Icon />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack
                      direction="row"
                      sx={{ justifyContent: "space-between", gap: 1, alignItems: "baseline" }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary", fontWeight: 600 }}
                      >
                        {k.label}
                        {e.symbol ? ` · ${e.symbol}` : ""}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary", whiteSpace: "nowrap" }}
                      >
                        {when(e.at, now)}
                      </Typography>
                    </Stack>
                    <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                      {e.title}
                    </Typography>
                    <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
                      {e.body}
                    </Typography>
                  </Box>
                </Stack>
              );
              return (
                <Card component="li" key={e._id.toHexString()}>
                  {e.href ? <CardLink href={e.href}>{body}</CardLink> : body}
                </Card>
              );
            })}
          </Stack>
        )}
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Get these as messages on your phone:{" "}
          <TextLink href="/settings/notify">Notifications</TextLink>. Open the app on your phone:{" "}
          <TextLink href="/settings/phone">Use on your phone</TextLink>.
        </Typography>
        <Box>
          <LinkButton href="/watchlist" size="small">
            Manage alerts on the Watchlist
          </LinkButton>
        </Box>
      </Stack>
    </AppShell>
  );
}
