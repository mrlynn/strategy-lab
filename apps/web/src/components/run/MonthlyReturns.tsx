import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import type { MonthlyReturnsRow } from "@strategy-lab/engine";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Green for gains, red for losses; stronger color for bigger moves (caps at ±8%). */
function tint(v: number | null): string | undefined {
  if (v == null || v === 0) return undefined;
  const a = Math.min(Math.abs(v) / 0.08, 1) * 0.55 + 0.08;
  return v > 0 ? `rgba(102, 187, 106, ${a.toFixed(2)})` : `rgba(239, 83, 80, ${a.toFixed(2)})`;
}

const cellText = (v: number | null) => (v == null ? "" : `${(v * 100).toFixed(1)}`);

export function MonthlyReturns({
  rows,
  benchmark,
}: {
  rows: MonthlyReturnsRow[];
  benchmark: string;
}) {
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Table size="small" sx={{ "& td, & th": { px: 0.75, textAlign: "right" } }}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ textAlign: "left !important" }}>Year</TableCell>
            {MONTHS.map((m) => (
              <TableCell key={m}>{m}</TableCell>
            ))}
            <TableCell sx={{ fontWeight: 700 }}>Year</TableCell>
            <TableCell>{benchmark}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.year}>
              <TableCell sx={{ textAlign: "left !important", fontWeight: 600 }}>{r.year}</TableCell>
              {r.months.map((v, i) => (
                <TableCell key={i} sx={{ bgcolor: tint(v) }}>
                  {cellText(v)}
                </TableCell>
              ))}
              <TableCell sx={{ bgcolor: tint(r.yearTotal), fontWeight: 700 }}>
                {cellText(r.yearTotal)}
              </TableCell>
              <TableCell sx={{ color: "text.secondary" }}>{cellText(r.benchmarkTotal)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        Percent change in the account each month. A month of 0.0 usually means the money sat in
        cash. The last column is {benchmark} for the same calendar year, to compare.
      </Typography>
    </Box>
  );
}
