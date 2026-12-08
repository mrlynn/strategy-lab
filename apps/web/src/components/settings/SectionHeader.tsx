import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { SettingsIcon } from "./SettingsIcon";
import { settingsItem } from "./sections";

/** The big icon, title and one-line summary at the top of a Settings section. */
export function SectionHeader({ id }: { id: string }) {
  const item = settingsItem(id);
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
      <SettingsIcon item={item} size={44} />
      <div>
        <Typography variant="h5" component="h2">
          {item.label}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {item.blurb}
        </Typography>
      </div>
    </Stack>
  );
}
