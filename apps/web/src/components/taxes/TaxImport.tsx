"use client";

import UploadFile from "@mui/icons-material/UploadFileOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { parseTaxFile, sharesText, type ParsedTaxFile } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { importTaxFileAction, type TaxImportOutcome } from "@/app/taxes/actions";
import { TextLink } from "@/components/links";
import { day, money } from "@/lib/format";
import { xlsxToCsv } from "@/lib/xlsx";

const PREVIEW = 25;

/**
 * Pick a gains-and-losses or trade-history file, check what the lab read,
 * then save. Read in the browser for the preview; the text goes only to the
 * lab's own server on Save, and the file itself is never stored.
 */
export function TaxImport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [parts, setParts] = useState<{ label: string; text: string }[] | null>(null);
  const [parsed, setParsed] = useState<ParsedTaxFile | null>(null);
  const [result, setResult] = useState<TaxImportOutcome | null>(null);
  const [pending, start] = useTransition();

  const reset = () => {
    setParts(null);
    setParsed(null);
    if (input.current) input.current.value = "";
  };
  const fail = (error: string) => {
    setParts(null);
    setParsed({ kind: null, broker: "", sales: [], buys: [], skipped: [], notes: [], error });
  };

  const pick = async (f: File | undefined) => {
    setResult(null);
    if (!f) return;
    if (/\.xls$/i.test(f.name))
      return fail(
        "That's an old-style Excel file (.xls). Save it as .xlsx or CSV, then pick that here.",
      );
    if (/\.xlsx$/i.test(f.name)) {
      let sheets;
      try {
        sheets = await xlsxToCsv(await f.arrayBuffer());
      } catch {
        return fail("The lab couldn't open that Excel file. Try saving it again as .xlsx or CSV.");
      }
      const good = sheets.map((sh) => ({ sh, p: parseTaxFile(sh.csv) })).filter((x) => !x.p.error);
      if (!good.length)
        return fail(
          `None of the tabs (${sheets.map((x) => x.name).join(", ")}) has sales or buys the lab can read.`,
        );
      setParts(good.map((g) => ({ label: `${f.name} › ${g.sh.name}`, text: g.sh.csv })));
      setParsed({
        kind: good[0]!.p.kind,
        broker: good[0]!.p.broker,
        sales: good.flatMap((g) => g.p.sales),
        buys: good.flatMap((g) => g.p.buys),
        skipped: good.flatMap((g) => g.p.skipped),
        notes: good.flatMap((g) => g.p.notes),
      });
      return;
    }
    const text = await f.text();
    setParts([{ label: f.name, text }]);
    setParsed(parseTaxFile(text));
  };

  const save = () =>
    parts &&
    start(async () => {
      const total = { salesAdded: 0, buysAdded: 0, duplicates: 0 };
      for (const p of parts) {
        const r = await importTaxFileAction(p.text, p.label);
        if (!r.ok) return setResult(r);
        total.salesAdded += r.salesAdded;
        total.buysAdded += r.buysAdded;
        total.duplicates += r.duplicates;
      }
      setResult({ ok: true, ...total });
      reset();
      router.refresh();
    });

  const count = (parsed?.sales.length ?? 0) + (parsed?.buys.length ?? 0);

  return (
    <Stack spacing={2}>
      <Box>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv,.xlsx,.xls"
          hidden
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <Button
          variant="contained"
          startIcon={<UploadFile />}
          onClick={() => input.current?.click()}
          disabled={pending}
        >
          Choose the downloaded file
        </Button>
      </Box>

      {result?.ok && (
        <Alert severity="success">
          Saved {result.salesAdded} sale(s) and {result.buysAdded} buy(s)
          {result.duplicates
            ? `; ${result.duplicates} were already in the lab and were skipped`
            : ""}
          . <TextLink href="/taxes">See your taxes</TextLink>.
        </Alert>
      )}
      {result && !result.ok && <Alert severity="error">{result.error}</Alert>}
      {parsed?.error && <Alert severity="error">{parsed.error}</Alert>}

      {parsed && !parsed.error && (
        <Stack spacing={2}>
          <Alert severity="info">
            Read as {parsed.kind === "sales" ? "a gains and losses file" : "a trade history"} from{" "}
            <b>{parsed.broker}</b>: {parsed.sales.length} sale(s)
            {parsed.kind === "trades" ? ` and ${parsed.buys.length} buy(s)` : ""}. Check them, then
            save. Importing the same file again later is safe: rows the lab already has are skipped.
          </Alert>
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>What</TableCell>
                  <TableCell>Stock</TableCell>
                  <TableCell align="right">Shares</TableCell>
                  <TableCell>Bought</TableCell>
                  <TableCell>Sold</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="right">Paid</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {parsed.sales.slice(0, PREVIEW).map((s, i) => (
                  <TableRow key={`s${i}`}>
                    <TableCell>Sale</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{s.symbol}</TableCell>
                    <TableCell align="right">{sharesText(s.shares)}</TableCell>
                    <TableCell>{s.acquired ? day(s.acquired) : "—"}</TableCell>
                    <TableCell>{day(s.sold)}</TableCell>
                    <TableCell align="right">{money(s.proceeds)}</TableCell>
                    <TableCell align="right">{s.cost != null ? money(s.cost) : "—"}</TableCell>
                  </TableRow>
                ))}
                {parsed.buys.slice(0, PREVIEW).map((b, i) => (
                  <TableRow key={`b${i}`}>
                    <TableCell>Buy</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{b.symbol}</TableCell>
                    <TableCell align="right">{sharesText(b.shares)}</TableCell>
                    <TableCell>{day(b.date)}</TableCell>
                    <TableCell>—</TableCell>
                    <TableCell align="right">—</TableCell>
                    <TableCell align="right">
                      {b.price != null ? money(b.price * b.shares) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          {count > PREVIEW * 2 && (
            <Typography variant="body2" color="text.secondary">
              Showing the first rows only; all {count} are saved.
            </Typography>
          )}
          {parsed.notes.length > 0 && (
            <Alert severity="info" variant="outlined">
              {parsed.notes.map((n) => (
                <Typography key={n} variant="body2">
                  {n}
                </Typography>
              ))}
            </Alert>
          )}
          {parsed.skipped.length > 0 && (
            <Alert severity="warning" variant="outlined">
              <Typography variant="subtitle2">Left out ({parsed.skipped.length})</Typography>
              {parsed.skipped.slice(0, 20).map((s) => (
                <Typography key={s.line} variant="body2">
                  Line {s.line}: {s.what} — {s.reason}
                </Typography>
              ))}
            </Alert>
          )}
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={save} disabled={pending || !count}>
              {pending ? "Saving…" : `Save ${count} row(s)`}
            </Button>
            <Button color="inherit" onClick={reset} disabled={pending}>
              Cancel
            </Button>
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}
