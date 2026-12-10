import "server-only";
import { layoutLines, type PdfTextItem } from "@strategy-lab/shared";

/**
 * A PDF's text, laid out in lines with gaps between columns, read on this
 * computer (pdf.js through unpdf). Nothing is uploaded anywhere. Returns ""
 * for a scanned statement, which is a picture with no text in it.
 */
export async function pdfText(bytes: Uint8Array): Promise<{ text: string; pages: number }> {
  const { extractTextItems, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  try {
    const { items, totalPages } = await extractTextItems(pdf);
    return { text: layoutLines(items as PdfTextItem[][]), pages: totalPages };
  } finally {
    await pdf.cleanup().catch(() => undefined);
  }
}
