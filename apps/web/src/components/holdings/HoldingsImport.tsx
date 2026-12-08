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
import { parsePortfolioCsv, sharesText, type ParsedPortfolio } from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { importPortfolio, type ImportOutcome } from "@/app/holdings/actions";
import { xlsxToCsv } from "@/lib/xlsx";
import { TextLink } from "@/components/links";
import { day, money } from "@/lib/format";

/**
 * Pick the portfolio file, check what the lab read from it, then save. The
 * file is read in the browser for the preview; only its text is sent to the
 * lab's own server when you press Save, and it's never stored as a file.
 */
export function HoldingsImport({ existingAccounts }: { existingAccounts: string[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{
    name: string;
    parts: { label: string; text: string }[];
  } | null>(null);
  const [parsed, setParsed] = useState<ParsedPortfolio | null>(null);
  const [result, setResult] = useState<ImportOutcome | null>(null);
  const [pending, startTransition] = useTransition();

  const fail = (error: string) => {
    setFile(null);
    setParsed({ broker: "Spreadsheet", accounts: [], skipped: [], asOf: null, error });
  };

  const pick = async (f: File | undefined) => {
    setResult(null);
    if (!f) return;
    if (/\.xls$/i.test(f.name))
      return fail(
        "That's an old-style Excel file (.xls). Open it in Numbers or Excel and save it as .xlsx or CSV, then pick that here.",
      );
    if (/\.xlsx$/i.test(f.name)) {
      // Every tab is read; the ones that hold positions are kept.
      let sheets;
      try {
        sheets = await xlsxToCsv(await f.arrayBuffer());
      } catch {
        return fail("The lab couldn't open that Excel file. Try saving it again as .xlsx or CSV.");
      }
      const good = sheets
        .map((sh) => ({ sh, p: parsePortfolioCsv(sh.csv) }))
        .filter((x) => !x.p.error);
      if (!good.length)
        return fail(
          `None of the tabs (${sheets.map((x) => x.name).join(", ")}) has holdings the lab can read. It needs a ticker column and a share-count column.`,
        );
      const ignored = sheets.filter((sh) => !good.some((g) => g.sh === sh)).map((sh) => sh.name);
      setFile({
        name: f.name,
        parts: good.map((g) => ({ label: `${f.name} › ${g.sh.name}`, text: g.sh.csv })),
      });
      setParsed({
        broker: good[0]!.p.broker,
        accounts: good.flatMap((g) => g.p.accounts),
        skipped: good.flatMap((g) => g.p.skipped),
        asOf: good.find((g) => g.p.asOf)?.p.asOf ?? null,
        notes: [
          ...good.flatMap((g) => g.p.notes ?? []),
          ...(ignored.length
            ? [`Tabs with nothing to import, skipped: ${ignored.join(", ")}.`]
            : []),
        ],
      });
      return;
    }
    const text = await f.text();
    setFile({ name: f.name, parts: [{ label: f.name, text }] });
    setParsed(parsePortfolioCsv(text));
  };

  const save = () =>
    file &&
    startTransition(async () => {
      let r: ImportOutcome | null = null;
      const total = {
        added: 0,
        updated: 0,
        removed: 0,
        newStocks: [] as string[],
        accounts: [] as string[],
      };
      for (const part of file.parts) {
        r = await importPortfolio(part.text, part.label);
        if (!r.ok) break;
        total.added += r.added;
        total.updated += r.updated;
        total.removed += r.removed;
        total.newStocks.push(...r.newStocks);
        total.accounts.push(...r.accounts);
      }
      if (r && !r.ok) return setResult(r);
      setResult({ ok: true, ...total });
      setFile(null);
      setParsed(null);
      if (input.current) input.current.value = "";
      router.refresh();
    });

  const positions = parsed?.accounts.flatMap((a) => a.positions) ?? [];
  const replacing = parsed?.accounts.filter((a) => existingAccounts.includes(a.name)) ?? [];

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
        {file && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {file.name}
          </Typography>
        )}
      </Box>

      {result?.ok && (
        <Alert severity="success">
          Saved. {result.added ? `${result.added} new holding(s)` : "No new holdings"}
          {result.updated ? `, ${result.updated} updated` : ""}
          {result.removed ? `, ${result.removed} no longer in the file removed` : ""}.{" "}
          {result.newStocks.length
            ? `Downloading price history for ${result.newStocks.join(", ")}; that takes a minute. `
            : ""}
          <TextLink href="/holdings">See what you own</TextLink>.
        </Alert>
      )}
      {result && !result.ok && <Alert severity="error">{result.error}</Alert>}

      {parsed?.error && <Alert severity="error">{parsed.error}</Alert>}

      {parsed && !parsed.error && (
        <Stack spacing={2}>
          <Alert severity="info">
            Read as a <b>{parsed.broker}</b> file
            {parsed.asOf ? ` made on ${day(parsed.asOf)}` : ""}: {positions.length} holding(s) in{" "}
            {parsed.accounts.map((a) => a.name).join(", ")}. Check them below, then save.
            {replacing.length > 0 && (
              <>
                {" "}
                This replaces what the lab has for {replacing.map((a) => a.name).join(", ")}:
                anything no longer in the file is removed, because the file is the newest list.
              </>
            )}
          </Alert>
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {parsed.accounts.length > 1 && <TableCell>Account</TableCell>}
                  <TableCell>Ticker</TableCell>
                  <TableCell align="right">Shares</TableCell>
                  <TableCell align="right">Price paid (each)</TableCell>
                  <TableCell align="right">Value in the file</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {positions.map((p) => (
                  <TableRow key={`${p.account}-${p.symbol}`}>
                    {parsed.accounts.length > 1 && <TableCell>{p.account}</TableCell>}
                    <TableCell sx={{ fontWeight: 700 }}>{p.symbol}</TableCell>
                    <TableCell align="right">{sharesText(p.shares)}</TableCell>
                    <TableCell align="right">
                      {p.costPerShare != null ? money(p.costPerShare) : "not in file"}
                    </TableCell>
                    <TableCell align="right">{money(p.value, 0)}</TableCell>
                  </TableRow>
                ))}
                {parsed.accounts
                  .filter((a) => a.cash != null)
                  .map((a) => (
                    <TableRow key={`${a.name}-cash`}>
                      {parsed.accounts.length > 1 && <TableCell>{a.name}</TableCell>}
                      <TableCell colSpan={3} sx={{ color: "text.secondary" }}>
                        Cash
                      </TableCell>
                      <TableCell align="right">{money(a.cash, 0)}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </Box>
          {parsed.notes && parsed.notes.length > 0 && (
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
              {parsed.skipped.map((s) => (
                <Typography key={s.line} variant="body2">
                  Line {s.line}: {s.what} — {s.reason}
                </Typography>
              ))}
            </Alert>
          )}
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={save} disabled={pending || !positions.length}>
              {pending ? "Saving…" : `Save ${positions.length} holding(s)`}
            </Button>
            <Button
              color="inherit"
              disabled={pending}
              onClick={() => {
                setFile(null);
                setParsed(null);
                if (input.current) input.current.value = "";
              }}
            >
              Cancel
            </Button>
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}
