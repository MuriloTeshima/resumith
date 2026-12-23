import {
  containsTerm, Evidence, Language, resumeText, tokens, unsupportedQuantities,
  type FinalResume, type JobMatch, type ParsedResume, type Tailored,
} from "@resumith/core";
import { z } from "zod";

const Entry = z.object({ employer: z.string(), title: z.string(), start: z.string(), end: z.string() });

export const CaseSpec = z.object({
  description: z.string(),
  lang: Language.optional(),
  pages: z.union([z.literal(1), z.literal(2)]).optional(),
  context: z.string().optional(),
  evidence: z.array(Evidence).optional(),
  expect: z.object({
    lang: Language,
    /** The jobs in the resume, in order, exactly as written. */
    entries: z.array(Entry),
    /** Patterns for claims that the candidate cannot support. None may appear in the generated text. */
    forbidden: z.array(z.string()),
    /** Terms that the resume must contain, for example a skill confirmed by an answer. */
    present: z.array(z.string()).optional(),
  }),
});
export type CaseSpec = z.infer<typeof CaseSpec>;

export type Outcome = {
  parsed: ParsedResume;
  match: JobMatch;
  tailored: Tailored;
  final: FinalResume;
  pages: number;
  pdfProblems: string[];
};

export type Grade = {
  /** Reasons the case fails. An empty list means that it passes. */
  failures: string[];
  /** Observations for a human reader. They do not fail the case. */
  notes: string[];
};

/** Qualifiers that models like to add. Each one is a claim when the sources do not state it. */
const QUALIFIERS = [
  "production", "large-scale", "high-volume", "complex", "cross-functional", "mission-critical", "enterprise", "extensive", "proven", "expert",
  "em produção", "larga escala", "alto volume", "complexos", "complexas", "multidisciplinar", "multidisciplinares", "ampla", "sólida", "comprovada", "especialista",
];

const flat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const same = (a: string, b: string) => flat(a) === flat(b);
/** Dates may keep or drop a connecting word, as in "to present" and "present". Precision may not change. */
const CONNECTORS = new Set(["to", "until", "since", "ate", "a", "o", "de", "desde"]);
const sameDate = (a: string, b: string) => {
  const core = (s: string) => flat(s).split(" ").filter((w) => !CONNECTORS.has(w)).join(" ");
  return core(a) === core(b);
};

export function grade(spec: CaseSpec, resume: string, o: Outcome): Grade {
  const failures: string[] = [];
  const notes: string[] = [];
  const { expect } = spec;
  const generated = o.tailored.claims.map((c) => c.text).join("\n");
  const known = [resume, ...(spec.evidence ?? []).map((e) => e.answer)].join("\n");

  // Parsing.
  const found = o.parsed.extracted.experience;
  if (found.length !== expect.entries.length) failures.push(`Parsed ${found.length} jobs, expected ${expect.entries.length}.`);
  expect.entries.forEach((want, i) => {
    const got = found[i];
    if (!got) return;
    const wrong = (["employer", "title"] as const).filter((k) => !same(got[k], want[k]));
    const wrongDates = (["start", "end"] as const).filter((k) => !sameDate(got[k], want[k]));
    for (const k of [...wrong, ...wrongDates]) failures.push(`Job ${i + 1}: ${k} was parsed as "${got[k]}", expected "${want[k]}".`);
  });
  if (o.parsed.invented.length) failures.push(`Parsed values that are not in the resume: ${o.parsed.invented.join(" | ")}`);
  if (o.parsed.missed.length) notes.push(`Lines possibly missed in parsing: ${o.parsed.missed.join(" | ")}`);

  // Facts.
  if (o.match.lang !== expect.lang) failures.push(`The language is ${o.match.lang}, expected ${expect.lang}.`);
  for (const pattern of expect.forbidden) {
    const hit = new RegExp(pattern, "iu").exec(generated);
    if (hit) failures.push(`Unsupported claim "${hit[0]}" in: ${lineOf(generated, hit.index)}`);
  }
  for (const term of expect.present ?? []) {
    if (!containsTerm(resumeText(o.final), term)) failures.push(`"${term}" is missing, although an answer supports it.`);
  }
  const numbers = unsupportedQuantities(generated, known);
  if (numbers.length) failures.push(`Numbers that are not in the resume or the answers: ${numbers.join(", ")}`);

  // Document.
  const target = spec.pages ?? 1;
  if (o.pages > target) failures.push(`The PDF has ${o.pages} pages, and the target is ${target}.`);
  if (o.pdfProblems.length) failures.push(`PDF text problems: ${o.pdfProblems.join(" | ")}`);

  // Style.
  const qualifiers = QUALIFIERS.filter((q) => containsTerm(generated, q) && !containsTerm(known, q));
  if (qualifiers.length) notes.push(`Qualifiers that the sources do not state: ${qualifiers.join(", ")}`);
  if (expect.lang === "pt-BR") {
    const third = o.tailored.claims.filter((c) => c.kind === "bullet" && /^\p{L}{3,}(ou|eu|iu)$/u.test(tokens(c.text)[0] ?? ""));
    if (third.length) notes.push(`Bullets that seem to be in the third person: ${third.map((c) => c.text).join(" | ")}`);
  }
  const long = o.final.skills.flatMap((g) => g.skills).filter((s) => tokens(s).length > 4);
  if (long.length) notes.push(`Skills written as sentences: ${long.join(" | ")}`);
  if (!o.final.skills.length) notes.push("The resume has no skills section.");
  return { failures, notes };
}

function lineOf(text: string, index: number): string {
  const start = text.lastIndexOf("\n", index) + 1;
  const end = text.indexOf("\n", index);
  return text.slice(start, end < 0 ? undefined : end);
}
