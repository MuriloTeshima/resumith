import { renderToBuffer } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { resumeValues } from "../pipeline.ts";
import type { FinalResume } from "../schema.ts";
import { squash } from "../text.ts";
import { Classic } from "./classic.tsx";

export async function renderPdf(resume: FinalResume, size = resume.lang === "en" ? ("LETTER" as const) : ("A4" as const)) {
  return new Uint8Array(await renderToBuffer(<Classic resume={resume} size={size} />));
}

export async function readPdf(data: Uint8Array): Promise<{ text: string; pages: string[] }> {
  // pdf.js takes ownership of the buffer it receives, so it gets a copy.
  const { text } = await extractText(await getDocumentProxy(data.slice()), { mergePages: false });
  return { text: text.join("\n"), pages: text };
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
