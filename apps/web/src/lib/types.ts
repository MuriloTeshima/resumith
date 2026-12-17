import { Claim, Evidence, ExtractedResume, JobAnalysis, Language, Requirement } from "@resumith/core";
import { z } from "zod";
import { MAX_TEXT, MIN_TEXT } from "./limits.ts";

const text = z.string().max(MAX_TEXT);
export const JobMatchSchema = z.object({ analysis: JobAnalysis, lang: Language, requirements: z.array(Requirement) });

export const ParseBody = z.object({ resume: text.min(1) });
export const MatchBody = z.object({
  resume: ExtractedResume,
  job: text.min(MIN_TEXT),
  context: text,
  lang: Language.optional(),
});
export const TailorBody = z.object({
  resume: ExtractedResume,
  match: JobMatchSchema,
  evidence: z.array(Evidence).max(20),
  context: text,
  pages: z.union([z.literal(1), z.literal(2)]),
});
export const PdfBody = z.object({
  resume: ExtractedResume,
  claims: z.array(Claim),
  lang: Language,
  size: z.enum(["A4", "LETTER"]),
});
export type PdfResult = { pdf: string; pages: number; problems: string[] };
