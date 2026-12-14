"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import { FIGURE } from "@/fonts";
import { LabSeal } from "@/components/brand/LabSeal";
import { brandGradient } from "@/components/brand/brand";
import type { Check } from "@/lib/lab-report";

export interface LabReportField {
  label: string;
  value: React.ReactNode;
  /** Plain explanation shown on hover. */
  hint?: string;
}

/**
 * The top of a backtest result, laid out like a signed page from a lab book:
 * the run's number, the specimen (which rules, which version), the conditions
 * it ran under, the checks it passed, and the seal. Every check is printed,
 * passed or not: a run without costs says so instead of quietly leaving it out.
 */
export function LabReport({
  label,
  fields,
  checks,
  sealed,
  signedBy,
  signedOn,
  actions,
}: {
  /** "No. 0042". */
  label: string;
  fields: LabReportField[];
  checks: Check[];
  sealed: boolean;
  signedBy: string;
  signedOn: string;
  actions?: React.ReactNode;
}) {
  return (
    <Card component="section" aria-label={`Lab report, run ${label}`}>
      {/* The brand's gradient as the top edge of the sheet. */}
      <Box
        aria-hidden
        sx={(t) => ({
          height: 3,
          backgroundImage: brandGradient("90deg"),
          ...t.applyStyles("dark", { backgroundImage: brandGradient("90deg", true) }),
        })}
      />
      <CardContent sx={{ p: { xs: 2, sm: 3 }, "&:last-child": { pb: { xs: 2, sm: 3 } } }}>
        <Stack
          direction="row"
          sx={{
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 2,
            mb: 2.5,
            flexWrap: "wrap",
          }}
        >
          <Stack direction="row" sx={{ alignItems: "baseline", gap: 1.5 }}>
            <Typography
              variant="overline"
              component="h2"
              sx={{ color: "text.secondary", lineHeight: 1 }}
            >
              Lab report
            </Typography>
            <Typography
              component="span"
              sx={{ ...FIGURE, fontSize: "1.0625rem", fontWeight: 600, letterSpacing: "0.02em" }}
            >
              Run {label}
            </Typography>
          </Stack>
          {actions && (
            <Stack direction="row" sx={{ gap: 1 }}>
              {actions}
            </Stack>
          )}
        </Stack>

        <Box
          sx={{
            display: "grid",
            gap: { xs: 3, md: 4 },
            gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1.25fr) minmax(0, 1fr) auto" },
            alignItems: "start",
          }}
        >
          {/* The conditions, like the header block of a lab sheet. */}
          <Box
            component="dl"
            sx={{
              m: 0,
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
              columnGap: 3,
              rowGap: 1.75,
            }}
          >
            {fields.map((f) => (
              <Box key={f.label} sx={{ minWidth: 0 }}>
                <Typography
                  component="dt"
                  variant="caption"
                  sx={{
                    color: "text.secondary",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    fontWeight: 600,
                    fontSize: "0.6875rem",
                  }}
                >
                  {f.hint ? (
                    <Tooltip title={f.hint} placement="top-start">
                      <Box
                        component="span"
                        sx={{
                          borderBottom: "1px dotted",
                          borderColor: "text.disabled",
                          cursor: "help",
                        }}
                      >
                        {f.label}
                      </Box>
                    </Tooltip>
                  ) : (
                    f.label
                  )}
                </Typography>
                <Typography
                  component="dd"
                  sx={{ m: 0, mt: 0.25, ...FIGURE, fontSize: "0.875rem", overflowWrap: "anywhere" }}
                >
                  {f.value}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* What was checked. */}
          <Box>
            <Typography
              variant="caption"
              component="h3"
              sx={{
                color: "text.secondary",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                fontWeight: 600,
                fontSize: "0.6875rem",
                mb: 1,
              }}
            >
              Checked on every simulated day
            </Typography>
            <Stack component="ul" spacing={1.25} sx={{ m: 0, p: 0, listStyle: "none" }}>
              {checks.map((c) => (
                <Stack
                  key={c.key}
                  component="li"
                  direction="row"
                  spacing={1.25}
                  sx={{ alignItems: "flex-start" }}
                >
                  <Box
                    aria-hidden
                    sx={(t) => ({
                      mt: "2px",
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                      color: c.ok ? "success.main" : "text.secondary",
                      backgroundColor: c.ok
                        ? `rgba(${t.vars!.palette.success.mainChannel} / 0.12)`
                        : t.vars!.palette.action.hover,
                    })}
                  >
                    {c.ok ? (
                      <CheckRoundedIcon sx={{ fontSize: 15 }} />
                    ) : (
                      <RemoveRoundedIcon sx={{ fontSize: 15 }} />
                    )}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {c.label}
                      <Box
                        component="span"
                        sx={{
                          position: "absolute",
                          width: 1,
                          height: 1,
                          overflow: "hidden",
                          clip: "rect(0 0 0 0)",
                        }}
                      >
                        {c.ok ? ": yes." : ": no."}
                      </Box>
                    </Typography>
                    <Typography variant="caption" component="p" sx={{ color: "text.secondary" }}>
                      {c.detail}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Box>

          {/* The seal and the signature. */}
          <Stack
            sx={{
              alignItems: "center",
              gap: 1.5,
              justifySelf: { xs: "center", md: "end" },
              minWidth: 180,
            }}
          >
            {sealed ? (
              <LabSeal label={label} />
            ) : (
              <Box
                sx={{
                  width: 148,
                  height: 148,
                  borderRadius: "50%",
                  border: "1.5px dashed",
                  borderColor: "divider",
                  display: "grid",
                  placeItems: "center",
                  textAlign: "center",
                  px: 3,
                }}
              >
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  Not sealed: this run didn&apos;t finish.
                </Typography>
              </Box>
            )}
            <Box sx={{ textAlign: "center", width: "100%" }}>
              <Box sx={{ borderTop: "1px solid", borderColor: "text.disabled", mx: 1, mb: 0.75 }} />
              <Typography
                variant="caption"
                component="p"
                sx={{ color: "text.secondary", fontStyle: "italic" }}
              >
                Signed, {signedBy}
              </Typography>
              <Typography
                variant="caption"
                component="p"
                sx={{ ...FIGURE, color: "text.secondary", fontSize: "0.6875rem" }}
              >
                {signedOn}
              </Typography>
            </Box>
          </Stack>
        </Box>
      </CardContent>
    </Card>
  );
}
