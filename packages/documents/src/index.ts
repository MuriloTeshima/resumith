import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_PAGES = 20;

/** A file problem with a message that can be shown to the user as it is. */
export class DocumentError extends Error {}

export async function readPdf(data: Uint8Array): Promise<{ text: string; pages: string[] }> {
  // pdf.js takes ownership of the buffer it receives, so it gets a copy.
  const pdf = await getDocumentProxy(data.slice());
  if (pdf.numPages > MAX_PAGES) throw new DocumentError(`This PDF has ${pdf.numPages} pages. The limit is ${MAX_PAGES}.`);
  const { text } = await extractText(pdf, { mergePages: false });
  return { text: text.join("\n"), pages: text };
}

const startsWith = (data: Uint8Array, signature: string) =>
  Buffer.from(data.subarray(0, signature.length)).toString("latin1") === signature;

/** Reads a resume file as text. The type comes from the content, not from the name. */
export async function readDocument(data: Uint8Array): Promise<string> {
  if (data.length > MAX_FILE_BYTES) throw new DocumentError("This file is larger than 5 MB.");
  if (startsWith(data, "%PDF-")) {
    const { text } = await readPdf(data).catch((error: unknown) => {
      if (error instanceof DocumentError) throw error;
      throw new DocumentError("This PDF could not be read. It may be damaged or protected by a password.");
    });
    if (text.trim().length < 50) throw new DocumentError("This PDF has no readable text. It looks like a scan, so paste the text instead.");
    return text;
  }
  if (startsWith(data, "PK\u0003\u0004")) {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(data) }).catch(() => {
      throw new DocumentError("This file could not be read as a Word document.");
    });
    return value.replace(/\n{3,}/g, "\n\n");
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (!text.includes("\0")) return text;
  } catch {
    // Not text. The error below covers it.
  }
  throw new DocumentError("This file type is not supported. Use a PDF, DOCX, TXT, or MD file.");
}
