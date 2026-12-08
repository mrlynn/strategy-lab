import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { COLLECTIONS, listRecentJobs } from "@strategy-lab/db";
import { AppShell } from "@/components/AppShell";
import { getDb } from "@/lib/db";
import { toJobView } from "@/lib/jobs";
import { MONO_FONT } from "@/fonts";
import { JobMonitor } from "./JobMonitor";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

async function loadStatus() {
  const db = getDb();
  const started = Date.now();
  await db.command({ ping: 1 });
  const pingMs = Date.now() - started;
  const infos = await db.listCollections().toArray();
  const byName = new Map(infos.map((c) => [c.name, c]));
  const collections = await Promise.all(
    Object.values(COLLECTIONS).map(async (name) => {
      const info = byName.get(name);
      return {
        name,
        exists: Boolean(info),
        kind: info?.type ?? "missing",
        count: info ? await db.collection(name).estimatedDocumentCount() : 0,
      };
    }),
  );
  const jobs = (await listRecentJobs(db, 20)).map(toJobView);
  return { database: db.databaseName, pingMs, collections, jobs };
}

export default async function SystemPage() {
  let status: Awaited<ReturnType<typeof loadStatus>> | null = null;
  let error: string | null = null;
  try {
    status = await loadStatus();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  return (
    <AppShell>
      <Stack spacing={3}>
        <PageHeader
          title="System"
          subtitle="The database, downloaded prices and background jobs, for when something looks stuck."
        />
        {error && <Alert severity="error">Database unreachable: {error}</Alert>}
        {status && (
          <>
            <Alert severity={status.collections.every((c) => c.exists) ? "success" : "warning"}>
              Connected to <code>{status.database}</code> in {status.pingMs} ms.
              {status.collections.some((c) => !c.exists) &&
                " Some collections are missing: run npm run db:setup or start the worker."}
            </Alert>
            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  Collections
                </Typography>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Name</TableCell>
                      <TableCell>Kind</TableCell>
                      <TableCell align="right">Documents (estimated)</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {status.collections.map((c) => (
                      <TableRow key={c.name}>
                        <TableCell sx={{ fontFamily: MONO_FONT }}>{c.name}</TableCell>
                        <TableCell>{c.kind}</TableCell>
                        <TableCell align="right">{c.count.toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography variant="h2" gutterBottom>
                  Jobs
                </Typography>
                <JobMonitor initialJobs={status.jobs} />
              </CardContent>
            </Card>
          </>
        )}
      </Stack>
    </AppShell>
  );
}
