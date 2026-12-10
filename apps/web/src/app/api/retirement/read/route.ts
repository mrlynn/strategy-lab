import {
  mergeDrafts,
  parseSegmentName,
  readStatementText,
  unseenNumbers,
  type StatementDraft,
} from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { aiStatus, describeAiError } from "@/lib/ai/ollama";
import { readStatementWithAi } from "@/lib/ai/statement";
import { pdfText } from "@/lib/pdf-text";

export const dynamic = "force-dynamic";

const MAX_BYTES = 15 * 1024 * 1024;

export interface ReadStatementResponse {
  draft: StatementDraft;
  /** Fields filled by the lab's own reader (exact copies from the text). */
  readFields: (keyof StatementDraft)[];
  /** Fields filled by the local AI. */
  aiFields: (keyof StatementDraft)[];
  /** Draft numbers not found anywhere in the statement, e.g. "value" or "positions.2.value". */
  unseen: string[];
  /** A statement layout the lab knows exactly, if recognised. */
  layout: string | null;
  /** The local model used, or why it wasn't. */
  ai: { model: string } | { skipped: string };
  pages: number;
  fileName: string;
}

/**
 * Reads a statement PDF and returns a draft to check. The file is read in
 * memory on this computer and thrown away: nothing is saved until the person
 * presses Save on the review screen.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const forceAi = form?.get("ai") === "1";
  if (!(file instanceof File))
    return NextResponse.json({ error: "Choose a PDF first." }, { status: 400 });
  if (file.size > MAX_BYTES)
    return NextResponse.json(
      { error: "That file is over 15 MB, too big for a statement." },
      { status: 400 },
    );
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-")
    return NextResponse.json({ error: "That isn't a PDF file." }, { status: 400 });

  let text: string;
  let pages: number;
  try {
    ({ text, pages } = await pdfText(bytes));
  } catch {
    return NextResponse.json(
      {
        error:
          "The lab couldn't open that PDF. If it's password-protected, save a copy without the password and try again.",
      },
      { status: 400 },
    );
  }
  if (text.replace(/\s/g, "").length < 100)
    return NextResponse.json(
      {
        error:
          "This PDF has no text in it: it's probably a scan (a picture of the paper). Use “Type it in instead” and copy the few numbers from the statement.",
      },
      { status: 400 },
    );

  const read = readStatementText(text);
  const complete = read.found.includes("value") && read.found.includes("asOf");
  let ai: ReadStatementResponse["ai"];
  let aiDraft: Partial<StatementDraft> | null = null;
  if (complete && read.layout && !forceAi) {
    ai = { skipped: "The lab knows this statement's layout, so it read it exactly without AI." };
  } else {
    const status = await aiStatus();
    if (!status.available || !status.model) {
      ai = { skipped: status.problem ?? "The local AI isn't running." };
    } else {
      try {
        aiDraft = await readStatementWithAi(status.model, text, req.signal);
        ai = { model: status.model };
      } catch (e) {
        ai = { skipped: describeAiError(e) };
      }
    }
  }

  const draft = mergeDrafts(read, aiDraft);
  const aiFields = aiDraft
    ? (Object.keys(draft) as (keyof StatementDraft)[]).filter(
        (k) => !read.found.includes(k) && aiDraft[k] != null && draft[k] === aiDraft[k],
      )
    : [];
  // Work out each segment's index, buffer and end date from its name.
  draft.positions = draft.positions.map((p) => {
    if (p.segment) return p;
    const s = parseSegmentName(p.name);
    if (!s) return p;
    return {
      ...p,
      kind: "segment",
      segment: { ...s, cap: null, startDate: null, startIndexValue: null, invested: null },
    };
  });
  if (draft.positions.some((p) => p.kind === "segment")) draft.isAnnuity = true;
  if (!draft.value && draft.positions.length)
    draft.value = Math.round(draft.positions.reduce((s, p) => s + p.value, 0) * 100) / 100;

  const body: ReadStatementResponse = {
    draft,
    readFields: read.found,
    aiFields,
    unseen: unseenNumbers(draft, text),
    layout: read.layout,
    ai,
    pages,
    fileName: file.name.slice(0, 120),
  };
  return NextResponse.json(body);
}
