import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip, { type ChipProps } from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { listStrategies, listSweeps, sweepsCollection } from "@strategy-lab/db";
import type { ReadingLevel } from "@strategy-lab/shared";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { LinkButton, TextLink } from "@/components/links";
import { PageExplainer } from "@/components/PageExplainer";
import { PageHeader } from "@/components/PageHeader";
import { AutoRefresh } from "@/components/run/AutoRefresh";
import { Term } from "@/components/Term";
import { getDb } from "@/lib/db";
import { day, signedPct } from "@/lib/format";

export const dynamic = "force-dynamic";

const CHIP: Record<ReadingLevel, { label: string; color: ChipProps["color"] }> = {
  good: { label: "Held up", color: "success" },
  caution: { label: "Patchy", color: "warning" },
  warning: { label: "Fitting the past", color: "error" },
  info: { label: "Too little to say", color: "default" },
};

export default async function GridsPage() {
  const db = getDb();
  const [sweeps, strategies] = await Promise.all([
    listSweeps(db, { limit: 50 }),
    listStrategies(db),
  ]);
  // The list leaves results out; fetch just the two readings for the table.
  const readings = new Map(
    (
      await sweepsCollection(db)
        .find(
          { _id: { $in: sweeps.map((s) => s._id) }, status: "complete" },
          {
            projection: {
              "result.grid.level": 1,
              "result.walkForward.level": 1,
              "result.walkForward.annual": 1,
            },
          },
        )
        .toArray()
    ).map((s) => [s._id.toHexString(), s.result]),
  );
  const active = sweeps.some((s) => s.status === "queued" || s.status === "running");

  return (
    <AppShell>
      <AutoRefresh active={active} />
      <Stack spacing={3}>
        <PageHeader
          title="Settings grid"
          subtitle="Try many versions of a strategy's numbers at once, see them as a heatmap, and replay history year by year the way you'd really have had to choose."
        />
        <PageExplainer>
          Every strategy has numbers someone picked: 50 and 200 days, a 10% stop. A{" "}
          <Term k="settingsGrid">settings grid</Term> runs the rules with many of those numbers at
          once. A real idea works across a broad patch of settings; a lucky one only works at one
          spot. The <Term k="walkForward">walk-forward test</Term> goes further: each year it picks
          the setting that looked best in the years before, then only counts the year after. If that
          number is much lower than the best square, the heatmap was flattering you.
        </PageExplainer>

        <Card>
          <CardContent>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
              Start a grid
            </Typography>
            {strategies.length ? (
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                {strategies.map((s) => (
                  <LinkButton
                    key={s._id.toHexString()}
                    variant="outlined"
                    size="small"
                    href={`/grids/new?strategy=${s._id.toHexString()}`}
                  >
                    {s.name}
                  </LinkButton>
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Save a strategy first: open <TextLink href="/strategies">Strategies</TextLink> and
                start from an example.
              </Typography>
            )}
          </CardContent>
        </Card>

        {sweeps.length === 0 ? (
          <EmptyState title="No settings grids yet">
            Pick a strategy above. The golden cross example is a good first one: try its two
            moving-average lengths against each other.
          </EmptyState>
        ) : (
          <Card>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Run</TableCell>
                  <TableCell>Strategy</TableCell>
                  <TableCell>Numbers tried</TableCell>
                  <TableCell>Heatmap</TableCell>
                  <TableCell align="right">
                    <Term k="walkForward">Walk-forward</Term> a year
                  </TableCell>
                  <TableCell align="right">Holding a year</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sweeps.map((s) => {
                  const id = s._id.toHexString();
                  const res = readings.get(id);
                  const chip = res?.grid ? CHIP[res.grid.level] : null;
                  return (
                    <TableRow key={id} hover>
                      <TableCell>
                        <TextLink href={`/grids/${id}`}>{day(s.createdAt.toISOString())}</TextLink>
                      </TableCell>
                      <TableCell>
                        {s.strategyName}{" "}
                        <Typography component="span" variant="caption" color="text.secondary">
                          v{s.strategyVersion}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {s.xKnob.label}
                        {s.yKnob ? ` × ${s.yKnob.label}` : ""}
                      </TableCell>
                      <TableCell>
                        {s.status === "complete" && chip ? (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={chip.label}
                            color={chip.color}
                          />
                        ) : (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={s.status === "failed" ? "Failed" : "Running"}
                            color={s.status === "failed" ? "error" : "default"}
                          />
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {signedPct(res?.walkForward?.annual.walkForward)}
                      </TableCell>
                      <TableCell align="right" sx={{ color: "text.secondary" }}>
                        {signedPct(res?.walkForward?.annual.hold)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </Stack>
    </AppShell>
  );
}
