"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPotAction } from "@/app/pots/actions";

export interface ExampleOption {
  id: string;
  name: string;
  tagline: string;
  idea: string;
  risks: string[];
  pace: string;
  /** Its last backtest, if it has been run before. */
  record?: string;
}

export interface StrategyOption {
  id: string;
  name: string;
  record?: string;
}

export function NewPotForm({
  examples,
  strategies,
  myStocks,
  defaultAmount = 10_000,
}: {
  examples: ExampleOption[];
  strategies: StrategyOption[];
  myStocks: string[];
  /** Settings > Testing defaults. */
  defaultAmount?: number;
}) {
  const router = useRouter();
  const [name, setName] = useState("Aggressive play money");
  const [amount, setAmount] = useState(String(defaultAmount));
  const [picked, setPicked] = useState<string[]>(["momentum-rotation"]);
  const [savedPicked, setSavedPicked] = useState<string[]>([]);
  const [withMine, setWithMine] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toggle = (list: string[], set: (x: string[]) => void, id: string) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const count = picked.length + savedPicked.length;
  const amt = Number(amount.replace(/[^0-9.]/g, ""));

  return (
    <Stack spacing={3}>
      <Card>
        <CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              sx={{ flex: 1 }}
            />
            <TextField
              label="Pretend amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              slotProps={{
                input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
              }}
              helperText="Use the amount you're actually thinking of setting aside."
              sx={{ width: { sm: 300 } }}
            />
          </Stack>
        </CardContent>
      </Card>

      <Box>
        <Typography variant="h2" gutterBottom>
          Pick 1 to 4 strategies
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          The pot is split evenly between them. These three are livelier than buying and holding.
          Read the risks: they&apos;re the reason a play-money test comes first.
        </Typography>
        <Stack spacing={2}>
          {examples.map((ex) => {
            const on = picked.includes(ex.id);
            return (
              <Card
                key={ex.id}
                variant="outlined"
                sx={{ borderColor: on ? "primary.main" : undefined, borderWidth: on ? 2 : 1 }}
              >
                <CardContent>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <FormControlLabel
                      control={
                        <Checkbox checked={on} onChange={() => toggle(picked, setPicked, ex.id)} />
                      }
                      label={
                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                          {ex.name}
                        </Typography>
                      }
                    />
                    <Chip size="small" label={ex.pace} />
                  </Stack>
                  <Typography sx={{ mt: 1 }}>{ex.tagline}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {ex.idea}
                  </Typography>
                  <Alert severity="warning" variant="outlined" sx={{ mt: 1.5 }}>
                    <Typography variant="subtitle2">Risks</Typography>
                    <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                      {ex.risks.map((r) => (
                        <li key={r}>
                          <Typography variant="body2">{r}</Typography>
                        </li>
                      ))}
                    </Box>
                  </Alert>
                  {ex.record && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      <b>Last backtest:</b> {ex.record}
                    </Typography>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Stack>
        {myStocks.length > 0 && (
          <FormControlLabel
            sx={{ mt: 1 }}
            control={
              <Checkbox checked={withMine} onChange={(e) => setWithMine(e.target.checked)} />
            }
            label={`Let these strategies also pick from my stocks (${myStocks.join(", ")})`}
          />
        )}
      </Box>

      {strategies.length > 0 && (
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            Or add strategies you&apos;ve saved
          </Typography>
          <Stack>
            {strategies.map((s) => (
              <FormControlLabel
                key={s.id}
                control={
                  <Checkbox
                    checked={savedPicked.includes(s.id)}
                    onChange={() => toggle(savedPicked, setSavedPicked, s.id)}
                  />
                }
                label={
                  <span>
                    {s.name}
                    {s.record && (
                      <Typography component="span" variant="body2" color="text.secondary">
                        {" "}
                        · {s.record}
                      </Typography>
                    )}
                  </span>
                }
              />
            ))}
          </Stack>
        </Box>
      )}

      <Alert severity="info" variant="outlined">
        Pretend money only: the lab never places real orders. The pot starts with tonight&apos;s
        close, so its first trades happen at the next market open. Expect it to take weeks or months
        before the comparison with SPY means much.
      </Alert>
      {error && <Alert severity="error">{error}</Alert>}
      <Box>
        <Button
          variant="contained"
          size="large"
          disabled={pending || count === 0 || count > 4 || !(amt >= 100)}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const r = await createPotAction({
                name,
                amount: amt,
                examples: picked,
                strategies: savedPicked,
                includeMyStocks: withMine,
              });
              if (!r.ok) setError(r.error);
              else router.push(`/pots/${r.potId}`);
            })
          }
        >
          {pending
            ? "Starting…"
            : count > 4
              ? "Pick at most 4"
              : `Start the pot${count > 1 ? ` (about ${Math.floor(100 / count)}% each)` : ""}`}
        </Button>
      </Box>
    </Stack>
  );
}
