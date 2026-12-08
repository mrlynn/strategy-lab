import CheckCircle from "@mui/icons-material/CheckCircleRounded";
import RemoveCircleOutline from "@mui/icons-material/RemoveCircleOutlineRounded";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Children, Fragment, isValidElement } from "react";

/**
 * The pieces every Settings section is built from, after macOS System
 * Settings: a titled group is a rounded card of rows, and each row has a
 * label, one plain line about what it does, and its control on the right.
 */

export function SettingsGroup({
  title,
  description,
  footer,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Small print under the card. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <Box component="section">
      {title && (
        <Typography variant="subtitle2" component="h2" sx={{ px: 0.5, mb: 0.25 }}>
          {title}
        </Typography>
      )}
      {description && (
        <Typography variant="body2" sx={{ px: 0.5, mb: 1, color: "text.secondary" }}>
          {description}
        </Typography>
      )}
      <Card sx={{ mt: title && !description ? 0.75 : 0 }}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <Divider sx={{ ml: 2 }} />}
            {row}
          </Fragment>
        ))}
      </Card>
      {footer && (
        <Typography
          variant="caption"
          component="p"
          sx={{ px: 0.5, mt: 0.75, color: "text.secondary" }}
        >
          {footer}
        </Typography>
      )}
    </Box>
  );
}

export function SettingRow({
  label,
  description,
  control,
  htmlFor,
  disabled,
  children,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Switch, segmented buttons, select... on the right (below on a phone). */
  control?: React.ReactNode;
  /** The control's id, so clicking the label focuses it. */
  htmlFor?: string;
  disabled?: boolean;
  /** Anything that goes under the row, full width. */
  children?: React.ReactNode;
}) {
  return (
    <Box sx={{ px: 2, py: 1.5, opacity: disabled ? 0.6 : 1 }}>
      {/* The control sits on the right, and drops below the words only when there's no room. */}
      <Stack
        direction="row"
        sx={{ gap: { xs: 1.25, sm: 2 }, alignItems: "center", flexWrap: "wrap" }}
      >
        <Box sx={{ flex: "1 1 240px", minWidth: 0 }}>
          <Typography
            variant="body1"
            component={htmlFor ? "label" : "p"}
            {...(htmlFor ? { htmlFor } : {})}
            sx={{ fontWeight: 500, display: "block" }}
          >
            {label}
          </Typography>
          {description && (
            <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
              {description}
            </Typography>
          )}
        </Box>
        {control && (
          <Box sx={{ flexShrink: 0, display: "flex", justifyContent: "flex-end", ml: "auto" }}>
            {control}
          </Box>
        )}
      </Stack>
      {children && <Box sx={{ mt: 1.5 }}>{children}</Box>}
    </Box>
  );
}

/** Whether a key in .env.local is set. Never shows the key itself. */
export function KeyChip({ set, optional }: { set: boolean; optional?: boolean }) {
  return set ? (
    <Chip
      size="small"
      color="success"
      icon={<CheckCircle />}
      label="Key set"
      sx={{ fontWeight: 500 }}
    />
  ) : (
    <Chip
      size="small"
      color={optional ? "default" : "warning"}
      icon={<RemoveCircleOutline />}
      label={optional ? "Not set (optional)" : "Missing"}
      sx={{ fontWeight: 500 }}
    />
  );
}

/** A monospace name like FINNHUB_API_KEY in running text. */
export function EnvName({ children }: { children: React.ReactNode }) {
  return (
    <Box
      component="code"
      sx={{
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "0.85em",
        px: 0.5,
        py: 0.1,
        borderRadius: "5px",
        bgcolor: "rgba(var(--mui-palette-text-primaryChannel) / 0.07)",
      }}
    >
      {children}
    </Box>
  );
}
