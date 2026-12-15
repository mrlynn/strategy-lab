"use client";

import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import { type Issue } from "@strategy-lab/engine";
import { withTestingDefaults, type TestingDefaults } from "@strategy-lab/shared";
import { useEffect, useRef, useState } from "react";
import { TextLink } from "@/components/links";
import { MONO_FONT } from "@/fonts";
import { readShared, type SharedStrategy } from "@/lib/strategy-share";
import type { MyStockOption } from "./RuleBuilder";
import { StrategyEditor } from "./StrategyEditor";

const MAX_FILE_BYTES = 64 * 1024;

export function ImportStrategy(props: {
  takenNames: string[];
  knownSymbols: string[];
  testing: TestingDefaults;
  testPercent: number;
  coverage: { first: string | null; last: string | null };
  myStocks: MyStockOption[];
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; problems?: Issue[] } | null>(null);
  const [loaded, setLoaded] = useState<{ s: SharedStrategy; n: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const open = async (raw: string) => {
    setBusy(true);
    setError(null);
    const r = await readShared(raw);
    setBusy(false);
    if (!r.ok) {
      setError({ text: r.error, ...(r.problems ? { problems: r.problems } : {}) });
      return;
    }
    setLoaded((prev) => ({ s: r.strategy, n: (prev?.n ?? 0) + 1 }));
    // Keep the code out of the address bar (and history) once it's been read.
    if (window.location.hash) window.history.replaceState(null, "", "/strategies/import");
  };

  // A share link puts the code after "#": read it straight away.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash) void open(hash);
  }, []);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      setError({ text: "That file is far bigger than any shared strategy, so it wasn't opened." });
      return;
    }
    await open(await f.text());
  };

  if (loaded) {
    const { s } = loaded;
    const taken = new Set(props.takenNames);
    let name = s.name;
    for (let i = 2; taken.has(name); i++) name = `${s.name} (${i})`;
    const symbols = s.spec.universe.type === "symbols" ? s.spec.universe.symbols : [];
    const known = new Set(props.knownSymbols);
    const missing = symbols.filter((x) => !known.has(x));
    return (
      <Stack spacing={3}>
        <Alert
          severity="success"
          variant="outlined"
          action={
            <Button color="inherit" size="small" onClick={() => setLoaded(null)}>
              Open a different one
            </Button>
          }
        >
          <AlertTitle>“{s.name}” opened and checked</AlertTitle>
          These rules came from someone else. They passed the same checks as your own (no peeking at
          future prices, nothing but rules), and they use your own starting money, costs and
          benchmark from Settings. Read “In plain English” on the right, then save or run them.
          Nothing is saved until you do.
          {s.notes && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="subtitle2">Their notes</Typography>
              <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>
                {s.notes}
              </Typography>
            </Box>
          )}
        </Alert>
        {missing.length > 0 && (
          <Alert severity="warning">
            You don&apos;t have prices for {missing.join(", ")} yet, so a backtest can&apos;t use{" "}
            {missing.length === 1 ? "it" : "them"}. Add {missing.length === 1 ? "it" : "them"} on{" "}
            <TextLink href="/stocks">My stocks</TextLink> first (it downloads the history), then
            come back to this page.
          </Alert>
        )}
        <StrategyEditor
          key={loaded.n}
          name={name}
          description={s.notes ?? ""}
          spec={withTestingDefaults(s.spec, props.testing)}
          testPercent={props.testPercent}
          coverage={props.coverage}
          myStocks={props.myStocks}
        />
      </Stack>
    );
  }

  return (
    <Card sx={{ maxWidth: 760 }}>
      <CardContent>
        <Stack spacing={2}>
          <Typography variant="body2">
            Paste the link or share code you were sent, or the text of a <code>.strategy.json</code>{" "}
            file. Or pick the file itself.
          </Typography>
          <TextField
            multiline
            minRows={4}
            maxRows={12}
            placeholder="http://localhost:3000/strategies/import#SL1.…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const f = e.dataTransfer.files[0];
              if (f) {
                e.preventDefault();
                void onFile(f);
              }
            }}
            slotProps={{
              htmlInput: {
                spellCheck: false,
                "aria-label": "Link, share code or file text",
                style: { fontFamily: MONO_FONT, fontSize: 13 },
              },
            }}
          />
          <Stack direction="row" spacing={1}>
            <Button variant="contained" disabled={busy || !text.trim()} onClick={() => open(text)}>
              Check and open
            </Button>
            <Button
              variant="outlined"
              startIcon={<UploadFileRoundedIcon />}
              onClick={() => fileInput.current?.click()}
            >
              Choose a file
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </Stack>
          {error && (
            <Alert severity="error">
              {error.text}
              {error.problems && (
                <Box component="ul" sx={{ pl: 2.5, mb: 0, mt: 0.5 }}>
                  {error.problems.slice(0, 8).map((p) => (
                    <li key={`${p.path}${p.message}`}>
                      {p.message}{" "}
                      <Box
                        component="span"
                        sx={{ fontFamily: MONO_FONT, opacity: 0.7, fontSize: 12 }}
                      >
                        {p.path}
                      </Box>
                    </li>
                  ))}
                </Box>
              )}
            </Alert>
          )}
          <Typography variant="body2" color="text.secondary">
            Shared strategies hold only rules: no code runs, and nothing from the sender&apos;s app
            comes with them. Opening a link reads it in this browser; it isn&apos;t sent anywhere.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
