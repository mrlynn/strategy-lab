import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { SettingsNav } from "@/components/settings/SettingsNav";

/** Settings, laid out like macOS System Settings: sections on the left, the chosen one on the right. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="Settings"
          subtitle="Make the lab work the way you like. Every choice has a sensible default, and changes save as you make them."
        />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "220px minmax(0, 1fr)" },
            gap: { xs: 1, md: 3 },
            alignItems: "start",
          }}
        >
          <Card
            sx={{
              p: 1,
              position: { md: "sticky" },
              top: { md: 88 },
              display: { xs: "none", md: "block" },
            }}
          >
            <SettingsNav variant="sidebar" />
          </Card>
          <Box sx={{ display: { xs: "block", md: "none" }, minWidth: 0 }}>
            <SettingsNav variant="row" />
          </Box>
          <Box sx={{ maxWidth: 1100, minWidth: 0 }}>{children}</Box>
        </Box>
      </Stack>
    </AppShell>
  );
}
