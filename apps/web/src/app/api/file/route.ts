import { DocumentError, MAX_FILE_BYTES, readDocument } from "@resumith/documents";
import { fail, guard } from "@/lib/server.ts";

/** Turns an uploaded resume into text. The file is not stored. */
export async function POST(request: Request) {
  const rejected = guard(request);
  if (rejected) return rejected;
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES + 10_000) return fail("This file is larger than 5 MB.", 413);
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return fail("No file was received.");
  try {
    return Response.json({ text: (await readDocument(new Uint8Array(await file.arrayBuffer()))).trim() });
  } catch (error) {
    if (error instanceof DocumentError) return fail(error.message, 422);
    console.error("File error:", error instanceof Error ? error.name : typeof error);
    return fail("This file could not be read. Paste the text instead.", 500);
  }
}
