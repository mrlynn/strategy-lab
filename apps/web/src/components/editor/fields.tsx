"use client";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type {
  Condition,
  Num,
  Operand,
  PositionField,
  PriceField,
  StrategySpec,
} from "@strategy-lab/shared";
import { INDICATOR_OUTPUTS } from "@strategy-lab/shared";
import { describeCondition } from "@strategy-lab/engine";
import { Term } from "@/components/Term";
import { COMPARE_OPS, changeOp, isSimple, type SimpleOp } from "./spec-helpers";

const PRICE_LABELS: Record<PriceField, string> = {
  close: "Closing price",
  open: "Opening price",
  high: "High",
  low: "Low",
  volume: "Volume (shares traded)",
  hl2: "Midpoint of high and low",
  hlc3: "Average of high, low, close",
};

const POSITION_LABELS: Record<PositionField, string> = {
  entryPrice: "Price paid",
  barsHeld: "Days held",
  highestCloseSinceEntry: "Best close since buying",
  lowestCloseSinceEntry: "Worst close since buying",
  unrealizedPct: "Open gain/loss %",
};

/** A number box that also understands `{ param: "fast" }`, shown as a chip. */
export function NumField({
  label,
  value,
  onChange,
  spec,
  width = 110,
  step,
  helperText,
}: {
  label: React.ReactNode;
  value: Num | undefined;
  onChange: (v: Num) => void;
  spec: StrategySpec;
  width?: number;
  step?: number;
  helperText?: React.ReactNode;
}) {
  if (value !== undefined && typeof value === "object") {
    const p = spec.parameters?.[value.param];
    return (
      <Stack spacing={0.5} sx={{ minWidth: width }}>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
        <Chip
          size="small"
          color="secondary"
          variant="outlined"
          label={`${value.param} = ${p?.default ?? "?"}`}
          onDelete={() => onChange(p?.default ?? 0)}
          title="Set by a parameter (change it under Parameters). Remove to type a fixed number."
        />
      </Stack>
    );
  }
  return (
    <TextField
      size="small"
      type="number"
      label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
      slotProps={{ htmlInput: { step: step ?? "any" } }}
      sx={{ width }}
      helperText={helperText}
    />
  );
}

type OperandKind = "price" | "ref" | "const" | "param" | "position" | "formula";

const kindOf = (o: Operand): OperandKind =>
  "price" in o
    ? "price"
    : "ref" in o
      ? "ref"
      : "const" in o
        ? "const"
        : "param" in o
          ? "param"
          : "position" in o
            ? "position"
            : "formula";

export function OperandEditor({
  value,
  onChange,
  spec,
  allowPosition,
}: {
  value: Operand;
  onChange: (o: Operand) => void;
  spec: StrategySpec;
  /** Position values (price paid, days held) only make sense in sell rules. */
  allowPosition: boolean;
}) {
  const kind = kindOf(value);
  const indicatorNames = Object.keys(spec.indicators);
  const paramNames = Object.keys(spec.parameters ?? {});

  const setKind = (k: OperandKind) => {
    if (k === kind) return;
    if (k === "price") onChange({ price: "close" });
    else if (k === "ref") onChange({ ref: indicatorNames[0] ?? "" });
    else if (k === "const") onChange({ const: 0 });
    else if (k === "param") onChange({ param: paramNames[0] ?? "" });
    else if (k === "position") onChange({ position: "entryPrice" });
  };

  if (kind === "formula")
    return (
      <Typography variant="body2" sx={{ fontStyle: "italic" }}>
        a formula (edit in JSON)
      </Typography>
    );

  return (
    <Stack
      direction="row"
      useFlexGap
      spacing={1}
      sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1.5 }}
    >
      <TextField
        select
        size="small"
        label="Kind"
        value={kind}
        onChange={(e) => setKind(e.target.value as OperandKind)}
        sx={{ width: 130 }}
      >
        <MenuItem value="price">Price</MenuItem>
        <MenuItem value="ref" disabled={!indicatorNames.length}>
          Indicator
        </MenuItem>
        <MenuItem value="const">Number</MenuItem>
        <MenuItem value="param" disabled={!paramNames.length}>
          Parameter
        </MenuItem>
        {allowPosition && <MenuItem value="position">Your position</MenuItem>}
      </TextField>

      {"price" in value && (
        <TextField
          select
          size="small"
          label="Which"
          value={value.price}
          onChange={(e) => onChange({ ...value, price: e.target.value as PriceField })}
          sx={{ width: 190 }}
        >
          {Object.entries(PRICE_LABELS).map(([k, l]) => (
            <MenuItem key={k} value={k}>
              {l}
            </MenuItem>
          ))}
        </TextField>
      )}

      {"ref" in value && (
        <>
          <TextField
            select
            size="small"
            label="Which"
            value={indicatorNames.includes(value.ref) ? value.ref : ""}
            onChange={(e) =>
              onChange({ ref: e.target.value, ...(value.offset ? { offset: value.offset } : {}) })
            }
            sx={{ width: 150 }}
          >
            {indicatorNames.map((n) => (
              <MenuItem key={n} value={n}>
                {n}
              </MenuItem>
            ))}
          </TextField>
          {(() => {
            const ind = spec.indicators[value.ref];
            const outs = ind ? INDICATOR_OUTPUTS[ind.type] : [];
            if (outs.length < 2) return null;
            return (
              <TextField
                select
                size="small"
                label="Line"
                value={value.output ?? outs[0]}
                onChange={(e) => onChange({ ...value, output: e.target.value })}
                sx={{ width: 120 }}
              >
                {outs.map((o) => (
                  <MenuItem key={o} value={o}>
                    {o}
                  </MenuItem>
                ))}
              </TextField>
            );
          })()}
        </>
      )}

      {("price" in value || "ref" in value) && (
        <TextField
          size="small"
          type="number"
          label={<Term k="offset">Days ago</Term>}
          value={value.offset ?? 0}
          onChange={(e) => {
            const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
            const { offset: _o, ...rest } = value;
            void _o;
            onChange(n ? { ...rest, offset: n } : rest);
          }}
          slotProps={{ htmlInput: { min: 0, step: 1 } }}
          sx={{ width: 90 }}
        />
      )}

      {"const" in value && (
        <TextField
          size="small"
          type="number"
          label="Value"
          value={value.const}
          onChange={(e) => onChange({ const: Number(e.target.value) || 0 })}
          sx={{ width: 110 }}
        />
      )}

      {"param" in value && (
        <TextField
          select
          size="small"
          label="Parameter"
          value={paramNames.includes(value.param) ? value.param : ""}
          onChange={(e) => onChange({ param: e.target.value })}
          sx={{ width: 150 }}
        >
          {paramNames.map((n) => (
            <MenuItem key={n} value={n}>
              {n} ({spec.parameters?.[n]?.default})
            </MenuItem>
          ))}
        </TextField>
      )}

      {"position" in value && (
        <TextField
          select
          size="small"
          label="Which"
          value={value.position}
          onChange={(e) => onChange({ position: e.target.value as PositionField })}
          sx={{ width: 200 }}
        >
          {Object.entries(POSITION_LABELS).map(([k, l]) => (
            <MenuItem key={k} value={k}>
              {l}
            </MenuItem>
          ))}
        </TextField>
      )}
    </Stack>
  );
}

const OP_HELP: Partial<Record<SimpleOp, string>> = {
  crossesAbove: "crossesAbove",
  crossesBelow: "crossesBelow",
};

/** One buy or sell condition: [value] [is above / crosses above / ...] [value]. */
export function ConditionEditor({
  value,
  onChange,
  spec,
  allowPosition,
}: {
  value: Condition;
  onChange: (c: Condition) => void;
  spec: StrategySpec;
  allowPosition: boolean;
}) {
  const params = Object.fromEntries(
    Object.entries(spec.parameters ?? {}).map(([k, p]) => [k, p.default]),
  );
  let sentence: string;
  try {
    sentence = describeCondition(value, spec, params);
  } catch {
    sentence = "";
  }

  if (!isSimple(value))
    return (
      <Stack spacing={0.5}>
        <Typography variant="body2">{sentence || "A combined condition."}</Typography>
        <Typography variant="caption" color="text.secondary">
          This condition combines several checks, which the builder doesn&apos;t edit yet. Change it
          in the JSON tab.
        </Typography>
      </Stack>
    );

  const op = value.op as SimpleOp;
  const help = OP_HELP[op];
  const label = (text: string) => (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{
        pt: { sm: 1 },
        mb: { xs: 1, sm: 0 },
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: 0.4,
      }}
    >
      {text}
    </Typography>
  );
  return (
    <Stack spacing={2}>
      {sentence && (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {sentence.charAt(0).toUpperCase() + sentence.slice(1)}.
        </Typography>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "64px 1fr" },
          columnGap: 2,
          rowGap: { xs: 0.5, sm: 1.5 },
          alignItems: "start",
        }}
      >
        {label("This")}
        <OperandEditor
          value={"left" in value ? value.left : (value as { value: Operand }).value}
          spec={spec}
          allowPosition={allowPosition}
          onChange={(o) =>
            onChange(
              "left" in value ? { ...value, left: o } : ({ ...value, value: o } as Condition),
            )
          }
        />
        {label("Test")}
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}
        >
          <TextField
            select
            size="small"
            value={op}
            aria-label="Comparison"
            onChange={(e) => onChange(changeOp(value, e.target.value as SimpleOp))}
            sx={{ width: 170 }}
          >
            {Object.entries(COMPARE_OPS).map(([k, l]) => (
              <MenuItem key={k} value={k}>
                {l}
              </MenuItem>
            ))}
          </TextField>
          {(op === "rising" || op === "falling") && "bars" in value && (
            <>
              <TextField
                size="small"
                type="number"
                value={value.bars}
                aria-label="Days in a row"
                onChange={(e) =>
                  onChange({
                    ...value,
                    bars: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                  })
                }
                sx={{ width: 80 }}
              />
              <Typography variant="body2">days in a row</Typography>
            </>
          )}
          {help && (
            <Typography variant="caption" color="text.secondary">
              <Term k={help}>What does this mean?</Term>
            </Typography>
          )}
        </Stack>
        {"right" in value && (
          <>
            {label("That")}
            <OperandEditor
              value={value.right}
              spec={spec}
              allowPosition={allowPosition}
              onChange={(o) => onChange({ ...value, right: o })}
            />
          </>
        )}
      </Box>
    </Stack>
  );
}
