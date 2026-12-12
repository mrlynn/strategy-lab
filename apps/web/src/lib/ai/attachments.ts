import { z } from "zod";

export const MAX_ATTACHMENTS = 4;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_ATTACHMENT_TEXT = 16000;
export const ATTACHMENT_ACCEPT = ".pdf,.txt,.md,.csv,.json,.log,.png,.jpg,.jpeg,.webp";

export const attachmentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("text"),
    name: z.string().min(1).max(120),
    text: z.string().min(1).max(MAX_ATTACHMENT_TEXT),
    truncated: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("image"),
    name: z.string().min(1).max(120),
    mime: z.enum(["image/png", "image/jpeg", "image/webp"]),
    data: z
      .string()
      .min(4)
      .max(Math.ceil(MAX_FILE_BYTES / 3) * 4)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
]);
export type ChatAttachment = z.infer<typeof attachmentSchema>;

export function imageMime(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  const head = new TextDecoder().decode(bytes.slice(0, 12));
  return head.startsWith("RIFF") && head.slice(8) === "WEBP" ? "image/webp" : null;
}

/** Split readings into bounded, individually citable excerpts. */
export function attachmentExcerpts(files: ChatAttachment[]) {
  return files.flatMap((file) =>
    file.kind === "text"
      ? Array.from({ length: Math.ceil(file.text.length / 1800) }, (_, i) => ({
          label: `Uploaded ${file.name} (excerpt ${i + 1}${file.truncated ? ", file shortened" : ""})`,
          value: file.text.slice(i * 1800, (i + 1) * 1800),
        }))
      : [],
  );
}
