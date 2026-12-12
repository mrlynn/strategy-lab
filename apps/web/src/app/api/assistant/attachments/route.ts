import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { pdfText } from "@/lib/pdf-text";
import {
  imageMime,
  MAX_ATTACHMENT_TEXT,
  MAX_FILE_BYTES,
  type ChatAttachment,
} from "@/lib/ai/attachments";

export async function POST(req: Request) {
  if (!(await auth())?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_FILE_BYTES)
    return NextResponse.json({ error: "Choose a nonempty file up to 4 MB." }, { status: 400 });
  const name =
    Array.from(file.name)
      .filter((c) => c.charCodeAt(0) >= 32)
      .join("")
      .slice(0, 120) || "Attachment";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (mime)
    return NextResponse.json({
      kind: "image",
      name,
      mime,
      data: Buffer.from(bytes).toString("base64"),
    } satisfies ChatAttachment);
  let text: string;
  try {
    if (new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") {
      ({ text } = await pdfText(bytes));
    } else if (/\.(txt|md|csv|json|log)$/i.test(name)) {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (text.includes("\0")) throw new Error("Binary file");
    } else {
      return NextResponse.json(
        { error: "Use PDF, TXT, Markdown, CSV, JSON, PNG, JPEG or WebP." },
        { status: 400 },
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Could not read this file. Use a UTF-8 text file or an unlocked PDF." },
      { status: 400 },
    );
  }
  if (!text.trim())
    return NextResponse.json(
      { error: "No readable text found. For a scanned PDF, attach a screenshot instead." },
      { status: 400 },
    );
  return NextResponse.json({
    kind: "text",
    name,
    text: text.slice(0, MAX_ATTACHMENT_TEXT),
    truncated: text.length > MAX_ATTACHMENT_TEXT,
  } satisfies ChatAttachment);
}
