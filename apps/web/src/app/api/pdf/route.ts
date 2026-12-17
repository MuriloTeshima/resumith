import { buildResume, withIds } from "@resumith/core";
import { readPdf } from "@resumith/documents";
import { pdfProblems, renderPdf } from "@resumith/templates";
import { fail, guard } from "@/lib/server.ts";
import { PdfBody, type PdfResult } from "@/lib/types.ts";

export async function POST(request: Request) {
  const rejected = guard(request);
  if (rejected) return rejected;
  const body = PdfBody.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("The app sent incomplete data. Reload the page and try again.");
  const { resume, claims, lang, size } = body.data;
  try {
    const final = buildResume(withIds(resume), claims, lang);
    const pdf = await renderPdf(final, size);
    const result: PdfResult = {
      pdf: Buffer.from(pdf).toString("base64"),
      pages: (await readPdf(pdf)).pages.length,
      problems: await pdfProblems(pdf, final),
    };
    return Response.json(result);
  } catch (error) {
    console.error("PDF error:", error instanceof Error ? error.name : typeof error);
    return fail("The PDF could not be created. Try again.", 500);
  }
}
