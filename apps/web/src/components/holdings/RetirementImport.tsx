"use client";

import Add from "@mui/icons-material/Add";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import EditNote from "@mui/icons-material/EditNoteOutlined";
import UploadFile from "@mui/icons-material/UploadFileOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {
  RETIREMENT_ACCOUNT_TYPES,
  RETIREMENT_ACCOUNT_TYPE_KEYS,
  SEGMENT_TYPES,
  emptyDraft,
  type PositionKind,
  type RetirementAccount,
  type RetirementAccountType,
  type Segment,
  type StatementDraft,
} from "@strategy-lab/shared";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { ReadStatementResponse } from "@/app/api/retirement/read/route";
import {
  saveRetirementAction,
  type RetirementOutcome,
  type SaveRetirementInput,
} from "@/app/holdings/retirement-actions";
import { TextLink } from "@/components/links";
import { day, money } from "@/lib/format";

type Origin = "read" | "ai" | "unseen" | null;

interface PosForm {
  key: number;
  name: string;
  kind: PositionKind;
  value: string;
  symbol: string;
  shares: string;
  cap: string;
  segment: Segment | null;
  origin: Origin;
}

interface Form {
  accountId: string;
  name: string;
  provider: string;
  accountType: RetirementAccountType;
  product: string;
  isAnnuity: boolean;
  numberMasked: string | null;
  asOf: string;
  periodStart: string | null;
  value: string;
  cashValue: string;
  contributionsTotal: string;
  contributionsPeriod: string;
  positions: PosForm[];
}

const NEW = "new";
let keySeq = 1;

const numText = (n: number | null | undefined) => (n == null ? "" : String(n));
const capText = (c: number | null | undefined) =>
  c == null ? "" : String(Math.round(c * 10000) / 100);

function parseNum(s: string): number | null {
  const t = s.replace(/[$,\s]/g, "");
  if (!t) return null;
  const neg = /^\(.*\)$/.test(t);
  const n = Number(t.replace(/[()]/g, ""));
  return Number.isFinite(n) ? (neg ? -n : n) : NaN;
}

function defaultName(d: StatementDraft): string {
  const type = RETIREMENT_ACCOUNT_TYPES[d.accountType].label.replace(" (not in an IRA)", "");
  return [d.provider, type].filter(Boolean).join(" ") || "Retirement account";
}

function toForm(
  d: StatementDraft,
  accounts: RetirementAccount[],
  origins?: ReadStatementResponse,
): Form {
  const match = accounts.find(
    (a) =>
      d.numberMasked &&
      a.numberMasked === d.numberMasked &&
      (!d.provider || !a.provider || a.provider === d.provider),
  );
  const fieldOrigin = (k: string): Origin =>
    !origins
      ? null
      : origins.unseen.includes(k)
        ? "unseen"
        : origins.readFields.includes(k as keyof StatementDraft)
          ? "read"
          : origins.aiFields.includes(k as keyof StatementDraft)
            ? "ai"
            : null;
  const posFrom = fieldOrigin("positions");
  return {
    accountId: match?.id ?? NEW,
    name: match?.name ?? defaultName(d),
    provider: d.provider ?? "",
    accountType: d.accountType,
    product: d.product ?? "",
    isAnnuity: d.isAnnuity,
    numberMasked: d.numberMasked,
    asOf: d.asOf ?? "",
    periodStart: d.periodStart,
    value: numText(d.value),
    cashValue: numText(d.cashValue),
    contributionsTotal: numText(d.contributionsTotal),
    contributionsPeriod: numText(d.contributionsPeriod),
    positions: d.positions.map((p, i) => ({
      key: keySeq++,
      name: p.name,
      kind: p.kind,
      value: numText(p.value),
      symbol: p.symbol ?? "",
      shares: numText(p.shares),
      cap: capText(p.segment?.cap),
      segment: p.segment,
      origin: origins?.unseen.some((u) => u.startsWith(`positions.${i}.`)) ? "unseen" : posFrom,
    })),
  };
}

function OriginChip({ origin }: { origin: Origin }) {
  if (!origin) return null;
  const c = {
    read: {
      label: "copied from the statement",
      color: "success" as const,
      tip: "The lab found this number printed in the statement and copied it exactly.",
    },
    ai: {
      label: "read by AI, check it",
      color: "info" as const,
      tip: "The local AI read this. It's usually right, but compare it with the statement.",
    },
    unseen: {
      label: "not in the statement, check it",
      color: "warning" as const,
      tip: "This number doesn't appear anywhere in the statement's text, so the AI may have worked it out or made it up. Fix it before saving.",
    },
  }[origin];
  return (
    <Tooltip title={c.tip}>
      <Chip size="small" variant="outlined" color={c.color} label={c.label} />
    </Tooltip>
  );
}

/**
 * Drop in a statement PDF (or type the numbers in), check what the lab read,
 * then save. Nothing is saved until Save is pressed, and the file is never kept.
 */
export function RetirementImport({ accounts }: { accounts: RetirementAccount[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<ReadStatementResponse | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [result, setResult] = useState<RetirementOutcome | null>(null);
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setRead(null);
    setForm(null);
    setError(null);
    if (input.current) input.current.value = "";
  };

  const pick = async (f: File | undefined, forceAi = false) => {
    setResult(null);
    setError(null);
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf")
      return setError(
        "Choose a PDF statement. For a spreadsheet of funds, use Type it in instead.",
      );
    setReading(f.name);
    try {
      const body = new FormData();
      body.set("file", f);
      if (forceAi) body.set("ai", "1");
      const res = await fetch("/api/retirement/read", { method: "POST", body });
      const j = (await res.json()) as ReadStatementResponse | { error: string };
      if (!res.ok || "error" in j) {
        setError("error" in j ? j.error : "The lab couldn't read that file.");
        return;
      }
      setRead(j);
      setForm(toForm(j.draft, accounts, j));
    } catch {
      setError("The lab couldn't read that file. Is the app still running?");
    } finally {
      setReading(null);
    }
  };

  const startManual = () => {
    setResult(null);
    setError(null);
    setRead(null);
    setForm(toForm(emptyDraft(), accounts));
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const setPos = (key: number, patch: Partial<PosForm>) =>
    setForm((f) =>
      f ? { ...f, positions: f.positions.map((p) => (p.key === key ? { ...p, ...patch } : p)) } : f,
    );

  const save = () => {
    if (!form) return;
    const value = parseNum(form.value);
    const bad = (s: string) => Number.isNaN(parseNum(s));
    if ([form.value, form.cashValue, form.contributionsTotal, form.contributionsPeriod].some(bad))
      return setResult({ ok: false, error: "One of the amounts isn't a number." });
    const positions: SaveRetirementInput["positions"] = [];
    for (const p of form.positions) {
      const v = parseNum(p.value);
      const shares = parseNum(p.shares);
      const cap = parseNum(p.cap);
      if (v == null || Number.isNaN(v))
        return setResult({ ok: false, error: `Give “${p.name || "a holding"}” a value.` });
      if (Number.isNaN(shares) || Number.isNaN(cap))
        return setResult({ ok: false, error: `Check the numbers for “${p.name}”.` });
      positions.push({
        name: p.name,
        kind: p.kind,
        value: v,
        symbol: p.symbol.trim() ? p.symbol.trim().toUpperCase() : null,
        shares: p.symbol.trim() ? shares : null,
        segment: p.segment ? { ...p.segment, cap: cap == null ? null : cap / 100 } : null,
      });
    }
    startTransition(async () => {
      const r = await saveRetirementAction({
        accountId: form.accountId === NEW ? null : form.accountId,
        name: form.name,
        provider: form.provider.trim() || null,
        accountType: form.accountType,
        product: form.product.trim() || null,
        isAnnuity: form.isAnnuity,
        numberMasked: form.numberMasked,
        asOf: form.asOf,
        periodStart: form.periodStart,
        value: value ?? NaN,
        cashValue: parseNum(form.cashValue),
        contributionsTotal: parseNum(form.contributionsTotal),
        contributionsPeriod: parseNum(form.contributionsPeriod),
        positions,
        fileName: read?.fileName ?? null,
        source: read ? "pdf" : "manual",
      });
      setResult(r);
      if (r.ok) {
        reset();
        router.refresh();
      }
    });
  };

  const origin = (k: string): Origin =>
    !read
      ? null
      : read.unseen.includes(k)
        ? "unseen"
        : read.readFields.includes(k as keyof StatementDraft)
          ? "read"
          : read.aiFields.includes(k as keyof StatementDraft)
            ? "ai"
            : null;

  const posSum = form?.positions.reduce((s, p) => s + (parseNum(p.value) || 0), 0) ?? 0;
  const total = form ? parseNum(form.value) : null;
  const sumOff = form && form.positions.length > 0 && total != null && Math.abs(posSum - total) > 1;

  return (
    <Stack spacing={2}>
      {!form && (
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
          <input
            ref={input}
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <Button
            variant="contained"
            startIcon={<UploadFile />}
            onClick={() => input.current?.click()}
            disabled={!!reading}
          >
            Choose a statement PDF
          </Button>
          <Button startIcon={<EditNote />} onClick={startManual} disabled={!!reading}>
            Type it in instead
          </Button>
        </Stack>
      )}

      {reading && (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Reading {reading}. If the local AI is needed this can take a minute.
          </Typography>
          <LinearProgress />
        </Box>
      )}

      {error && <Alert severity="error">{error}</Alert>}
      {result?.ok && (
        <Alert severity="success">
          Saved{result.replaced ? ", replacing the statement you'd saved for the same date" : ""}.{" "}
          {result.downloading?.length
            ? `Downloading prices for ${result.downloading.join(", ")} so the lab can follow them. `
            : ""}
          It&apos;s below.
        </Alert>
      )}
      {result && !result.ok && <Alert severity="error">{result.error}</Alert>}

      {form && (
        <Stack spacing={2.5}>
          {read ? (
            <Alert severity="info">
              Read {read.fileName} ({read.pages} page{read.pages === 1 ? "" : "s"}).{" "}
              {read.layout
                ? "The lab recognised this statement's layout and copied the numbers exactly. "
                : "ai" in read && "model" in read.ai
                  ? `The lab copied what it recognised and the local AI (${read.ai.model}, on this computer) read the rest. `
                  : "The lab copied what it recognised. "}
              {"skipped" in read.ai && !read.layout && (
                <>The AI didn&apos;t help: {read.ai.skipped} </>
              )}
              <b>Compare each number with your statement before saving.</b> Your name and address
              are never saved, and the account number is cut to its last four digits.
            </Alert>
          ) : (
            <Alert severity="info">
              Copy the numbers from your statement. The total value and the date are all the lab
              needs; the rest makes the page more useful.
            </Alert>
          )}

          <Typography variant="h3">The account</Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                select
                fullWidth
                label="Save to"
                value={form.accountId}
                onChange={(e) => {
                  const a = accounts.find((x) => x.id === e.target.value);
                  setForm((f) =>
                    f
                      ? {
                          ...f,
                          accountId: e.target.value,
                          ...(a
                            ? {
                                name: a.name,
                                accountType: a.accountType,
                                provider: f.provider || a.provider || "",
                                product: f.product || a.product || "",
                              }
                            : {}),
                        }
                      : f,
                  );
                }}
                helperText={
                  form.accountId === NEW
                    ? "A new account. Pick an existing one to add this as its newer (or older) statement."
                    : "Adds this statement to that account's history."
                }
              >
                <MenuItem value={NEW}>A new account</MenuItem>
                {accounts.map((a) => (
                  <MenuItem key={a.id} value={a.id}>
                    {a.name}
                    {a.numberMasked ? ` (${a.numberMasked})` : ""}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Name it"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                helperText="Anything that helps you tell your accounts apart."
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                select
                fullWidth
                label="Kind of account"
                value={form.accountType}
                onChange={(e) => set("accountType", e.target.value as RetirementAccountType)}
                helperText={RETIREMENT_ACCOUNT_TYPES[form.accountType].short}
              >
                {RETIREMENT_ACCOUNT_TYPE_KEYS.map((k) => (
                  <MenuItem key={k} value={k}>
                    {RETIREMENT_ACCOUNT_TYPES[k].label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Company"
                value={form.provider}
                onChange={(e) => set("provider", e.target.value)}
                placeholder="Equitable, Fidelity, Vanguard…"
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <TextField
                fullWidth
                label="Product or plan (optional)"
                value={form.product}
                onChange={(e) => set("product", e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={form.isAnnuity}
                    onChange={(e) => set("isAnnuity", e.target.checked)}
                  />
                }
                label="It's an annuity (a contract with an insurance company)"
              />
              {form.numberMasked && (
                <Typography variant="body2" color="text.secondary">
                  Account number kept as {form.numberMasked}.
                </Typography>
              )}
            </Grid>
          </Grid>

          <Typography variant="h3">The statement</Typography>
          <Grid container spacing={2}>
            {(
              [
                ["asOf", "Statement date (end of period)", "date", "The date the values are from."],
                [
                  "value",
                  "Total account value",
                  "money",
                  "What the whole account was worth on that date.",
                ],
                [
                  "cashValue",
                  "Cash value (optional)",
                  "money",
                  "What you'd get if you closed it that day, after surrender charges. Annuities show it; most IRAs don't.",
                ],
                [
                  "contributionsTotal",
                  "Everything you've put in (optional)",
                  "money",
                  "Lets the lab show how much it has grown. Often labelled “since purchase” or “since inception”.",
                ],
              ] as const
            ).map(([k, label, kind, help]) => (
              <Grid key={k} size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  type={kind === "date" ? "date" : "text"}
                  label={label}
                  value={form[k]}
                  onChange={(e) => set(k, e.target.value)}
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: kind === "money" ? { inputMode: "decimal" } : undefined,
                  }}
                  helperText={help}
                />
                <Box sx={{ mt: 0.5 }}>
                  <OriginChip origin={origin(k)} />
                </Box>
              </Grid>
            ))}
          </Grid>

          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="h3">What it holds</Typography>
            <Button
              size="small"
              startIcon={<Add />}
              onClick={() =>
                set("positions", [
                  ...form.positions,
                  {
                    key: keySeq++,
                    name: "",
                    kind: "fund",
                    value: "",
                    symbol: "",
                    shares: "",
                    cap: "",
                    segment: null,
                    origin: null,
                  },
                ])
              }
            >
              Add a fund or option
            </Button>
          </Stack>
          {form.positions.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Optional. Add the funds inside the account if you&apos;d like to see them. A fund with
              a ticker (like VFIAX) gets its value updated every day from market prices.
            </Typography>
          ) : (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ minWidth: 260 }}>Name</TableCell>
                    <TableCell align="right">Value</TableCell>
                    <TableCell>Ticker</TableCell>
                    <TableCell>Shares</TableCell>
                    <TableCell>Details</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {form.positions.map((p) => (
                    <TableRow key={p.key}>
                      <TableCell>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          maxRows={3}
                          value={p.name}
                          placeholder="Fund or option name"
                          onChange={(e) => setPos(p.key, { name: e.target.value })}
                        />
                        <Box sx={{ mt: 0.5 }}>
                          <OriginChip origin={p.origin} />
                        </Box>
                      </TableCell>
                      <TableCell align="right">
                        <TextField
                          size="small"
                          value={p.value}
                          onChange={(e) => setPos(p.key, { value: e.target.value })}
                          slotProps={{
                            htmlInput: { inputMode: "decimal", style: { textAlign: "right" } },
                          }}
                          sx={{ width: 130 }}
                        />
                      </TableCell>
                      <TableCell>
                        {p.segment ? (
                          <Typography variant="body2" color="text.secondary">
                            —
                          </Typography>
                        ) : (
                          <TextField
                            size="small"
                            value={p.symbol}
                            placeholder="none"
                            onChange={(e) =>
                              setPos(p.key, { symbol: e.target.value.toUpperCase().slice(0, 6) })
                            }
                            sx={{ width: 90 }}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        {!p.segment && p.symbol && (
                          <TextField
                            size="small"
                            value={p.shares}
                            onChange={(e) => setPos(p.key, { shares: e.target.value })}
                            slotProps={{ htmlInput: { inputMode: "decimal" } }}
                            sx={{ width: 110 }}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        {p.segment ? (
                          <Stack spacing={0.5}>
                            <Typography variant="body2">
                              {p.segment.index} · {SEGMENT_TYPES[p.segment.type].label}
                              {p.segment.years ? ` · ${p.segment.years} yr` : ""}
                              {p.segment.buffer != null
                                ? ` · −${Math.round(p.segment.buffer * 100)}% buffer`
                                : ""}
                              {p.segment.maturity ? ` · ends ${day(p.segment.maturity)}` : ""}
                            </Typography>
                            <TextField
                              size="small"
                              label="Cap %"
                              value={p.cap}
                              onChange={(e) => setPos(p.key, { cap: e.target.value })}
                              slotProps={{ htmlInput: { inputMode: "decimal" } }}
                              sx={{ width: 110 }}
                            />
                          </Stack>
                        ) : (
                          <TextField
                            select
                            size="small"
                            value={p.kind}
                            onChange={(e) =>
                              setPos(p.key, { kind: e.target.value as PositionKind })
                            }
                            sx={{ width: 120 }}
                          >
                            <MenuItem value="fund">Fund</MenuItem>
                            <MenuItem value="cash">Cash</MenuItem>
                            <MenuItem value="other">Other</MenuItem>
                          </TextField>
                        )}
                      </TableCell>
                      <TableCell>
                        <IconButton
                          size="small"
                          aria-label="Remove"
                          onClick={() =>
                            set(
                              "positions",
                              form.positions.filter((x) => x.key !== p.key),
                            )
                          }
                        >
                          <DeleteOutline fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
          {sumOff && (
            <Alert severity="warning" variant="outlined">
              The holdings add up to {money(posSum)}, but the total value is {money(total)}.
              That&apos;s fine if some holdings are left out; otherwise check for a mistyped number.
            </Alert>
          )}

          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={save} disabled={pending}>
              {pending ? "Saving…" : "Save this statement"}
            </Button>
            <Button color="inherit" onClick={reset} disabled={pending}>
              Cancel
            </Button>
          </Stack>
        </Stack>
      )}
      {!form && !reading && accounts.length > 0 && (
        <Typography variant="body2" color="text.secondary">
          Each new statement adds a point to the account&apos;s history. Saving a statement for a
          date you&apos;ve already saved replaces it.{" "}
          <TextLink href="#accounts">See your accounts</TextLink>.
        </Typography>
      )}
    </Stack>
  );
}
