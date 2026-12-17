import { renderToBuffer } from "@react-pdf/renderer";
import { resumeValues, squash, type FinalResume } from "@resumith/core";
import { readPdf } from "@resumith/documents";
import { Classic } from "./classic.tsx";

export type PageSize = "A4" | "LETTER";

export async function renderPdf(resume: FinalResume, size: PageSize = resume.lang === "en" ? "LETTER" : "A4") {
  return new Uint8Array(await renderToBuffer(<Classic resume={resume} size={size} />));
}

/** Values that are missing from the PDF's text or appear out of order. */
export async function pdfProblems(data: Uint8Array, resume: FinalResume): Promise<string[]> {
  const text = squash((await readPdf(data)).text);
  const problems: string[] = [];
  let position = 0;
  for (const value of resumeValues(resume)) {
    const wanted = squash(value);
    if (!wanted) continue;
    const at = text.indexOf(wanted, position);
    if (at >= 0) position = at + wanted.length;
    else problems.push(`${text.includes(wanted) ? "Out of order" : "Missing"}: ${value}`);
  }
  return problems;
}
