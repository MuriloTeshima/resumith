import * as prompts from "./prompts.ts";
import { checkClaim, citedText, inventedValues, missedLines, type CheckContext, type Claim } from "./checks.ts";
import type { LlmClient, PipelineStep } from "./llm/types.ts";
import {
  ExtractedResume, JobAnalysis, Match, Repair, Review, TailoredDraft,
  sourceMap, withIds, type BaseResume, type FinalResume, type Language, type Source,
} from "./schema.ts";
import { containsTerm, squash } from "./text.ts";

export type PipelineInput = {
  resume: string;
  job: string;
  context?: string;
  evidence?: string[];
  lang?: Language;
  pages?: 1 | 2;
  /** Continue even if parsed values do not appear in the resume text. */
  acceptParse?: boolean;
};

export type Intervention = {
  path: string;
  rejected: string;
  problems: string[];
  /** What the resume contains now. Null means that the item was removed. */
  result: string | null;
  action: "rewritten" | "restored original" | "removed";
};

export type StepRecord = { step: PipelineStep; input: number; output: number; ms: number };

export type PipelineResult = {
  base: BaseResume;
  analysis: JobAnalysis;
  requirements: { text: string; importance: string; status: string; sources: string[]; question: string }[];
  resume: FinalResume;
  claims: Claim[];
  interventions: Intervention[];
  omitted: { id: string; text: string }[];
  coverage: { term: string; base: boolean; tailored: boolean }[];
  warnings: string[];
  steps: StepRecord[];
};

/** Stops the run because the user has to look at the parsed resume first. */
export class ParseError extends Error {
  constructor(readonly values: string[]) {
    super("Some parsed values do not appear in the resume text.");
  }
}

export async function runPipeline(
  llm: LlmClient,
  input: PipelineInput,
  onStep: (step: PipelineStep) => void = () => {},
): Promise<PipelineResult> {
  const steps: StepRecord[] = [];
  const warnings: string[] = [];
  const call: LlmClient["generateObject"] = async (request) => {
    onStep(request.step);
    const start = performance.now();
    const result = await llm.generateObject(request);
    steps.push({ step: request.step, ...result.usage, ms: Math.round(performance.now() - start) });
    return result;
  };
  const ask = async <T>(step: PipelineStep, system: string, data: unknown, schema: Parameters<typeof call<T>>[0]["schema"]) =>
    (await call<T>({ step, system, input: JSON.stringify(data), schema })).data;

  // 1. Read the resume.
  let extracted = await ask("extract", prompts.extract, { resume: input.resume }, ExtractedResume);
  let invented = inventedValues(extracted, input.resume);
  if (invented.length) {
    extracted = await ask("extract", prompts.extract, { resume: input.resume, problems: invented }, ExtractedResume);
    invented = inventedValues(extracted, input.resume);
  }
  if (invented.length) {
    if (!input.acceptParse) throw new ParseError(invented);
    warnings.push(`Parsed values that are not in the resume text: ${invented.join(" | ")}`);
  }
  for (const line of missedLines(extracted, input.resume)) warnings.push(`Possibly missed while parsing: "${line}"`);
  const base = withIds(extracted);
  const sources = sourceMap(base, input.evidence ?? []);
  const sourceData = Object.fromEntries([...sources].map(([id, s]) => [id, s.text]));

  // 2. Analyze the job.
  const context = input.context ?? "";
  const rawAnalysis = await ask("analyze", prompts.analyze, { posting: input.job, context }, JobAnalysis);
  const posting = squash(input.job);
  const analysis: JobAnalysis = {
    ...rawAnalysis,
    requirements: rawAnalysis.requirements.filter((r) => squash(r.quote) && posting.includes(squash(r.quote))),
    keywords: rawAnalysis.keywords.filter((k) => containsTerm(input.job, k.term)),
  };
  const lang = input.lang ?? (analysis.language !== "other" ? analysis.language : base.language === "pt-BR" ? "pt-BR" : "en");

  // 3. Match the job with the candidate.
  const { matches } = await ask(
    "match",
    prompts.match,
    {
      requirements: analysis.requirements.map((r, number) => ({ number, text: r.text, importance: r.importance })),
      sources: sourceData,
      questionLanguage: lang,
    },
    Match,
  );
  let questions = 0;
  const requirements = analysis.requirements.map((r, i) => {
    const m = matches.find((x) => x.requirement === i);
    const cited = (m?.sources ?? []).filter((id) => sources.has(id));
    const status = m && cited.length ? m.status : "missing";
    const question = m && status !== "supported" && m.question && questions++ < 5 ? m.question : "";
    return { text: r.text, importance: r.importance, status, sources: status === "missing" ? [] : cited, question };
  });

  // 4. Tailor. Contact details are not sent, because the model does not need them.
  const draft = await ask(
    "tailor",
    prompts.tailor(lang, input.pages ?? 1),
    {
      job: { title: analysis.title, company: analysis.company, keywords: analysis.keywords, requirements },
      context,
      experienceIds: base.experience.map((e) => e.id),
      projectIds: base.projects.map((p) => p.id),
      sources: sourceData,
    },
    TailoredDraft,
  );

  // 5. Verify.
  const ctx: CheckContext = {
    sources,
    tools: [...new Set([
      ...analysis.keywords.filter((k) => k.kind === "tool").map((k) => k.term),
      ...(lang === base.language ? base.skills.flatMap((g) => g.skills.map((s) => s.text)) : []),
    ])],
    translated: lang !== base.language,
  };
  const verify = async (claims: Claim[]): Promise<Map<string, string[]>> => {
    const problems = new Map(claims.map((c) => [c.path, checkClaim(c, ctx)]));
    const toReview = claims.filter(
      (c) => !problems.get(c.path)!.length && c.kind !== "group" && (c.kind !== "skill" || ctx.translated),
    );
    if (toReview.length) {
      const items = toReview.map((c) => ({ path: c.path, statement: c.text, sources: citedText(c, sources) }));
      const { verdicts } = await ask("review", prompts.review, { items }, Review);
      for (const c of toReview) {
        const v = verdicts.find((x) => x.path === c.path);
        if (!v) problems.get(c.path)!.push("The reviewer returned no verdict.");
        else if (v.verdict !== "supported") problems.get(c.path)!.push(`Reviewer: ${v.verdict}. ${v.reason}`);
      }
    }
    return problems;
  };

  const claims = toClaims(draft, base, warnings);
  const firstProblems = await verify(claims);
  const failed = claims.filter((c) => firstProblems.get(c.path)!.length);
  const passed = new Map(claims.filter((c) => !failed.includes(c)).map((c) => [c.path, c]));
  const interventions: Intervention[] = [];

  if (failed.length) {
    const items = failed.map((c) => ({
      path: c.path,
      text: c.text,
      problems: firstProblems.get(c.path),
      allowedSources: Object.fromEntries(
        [...sources].filter(([id, s]) =>
          c.owner ? s.owner === c.owner || s.kind === "evidence" : c.kind === "skill" ? c.sources.includes(id) : true,
        ).map(([id, s]) => [id, s.text]),
      ),
    }));
    const fixed = await ask("repair", prompts.repair(lang), { items }, Repair);
    const retried = failed.flatMap((c) => {
      const f = fixed.items.find((x) => x.path === c.path);
      return f ? [{ ...c, text: f.text, sources: f.sources }] : [];
    });
    const secondProblems = retried.length ? await verify(retried) : new Map<string, string[]>();
    for (const c of retried) if (!secondProblems.get(c.path)!.length) passed.set(c.path, c);
    for (const c of failed) {
      const ok = passed.get(c.path);
      const fallback = ok ? null : originalOf(c, sources, [...passed.values()]);
      if (fallback) passed.set(c.path, fallback);
      interventions.push({
        path: c.path,
        rejected: c.text,
        problems: [...firstProblems.get(c.path)!, ...(secondProblems.get(c.path) ?? []).map((p) => `After the retry: ${p}`)],
        result: ok?.text ?? fallback?.text ?? null,
        action: ok ? "rewritten" : fallback ? "restored original" : "removed",
      });
    }
  }

  const { resume, claims: used } = assemble(base, claims, passed, lang);
  const cited = new Set(used.flatMap((c) => c.sources));
  const omitted = [...sources]
    .filter(([id, s]) => !cited.has(id) && (s.kind === "bullet" || s.kind === "skill"))
    .map(([id, s]) => ({ id, text: s.text }));
  if (ctx.translated) {
    warnings.push("Job titles, education, certifications, and other sections are still in the resume's original language.");
  }
  const tailoredText = resumeText(resume);
  return {
    base, analysis, requirements, resume, claims: used, interventions, omitted, warnings, steps,
    coverage: analysis.keywords.map(({ term }) => ({
      term,
      base: containsTerm(input.resume, term),
      tailored: containsTerm(tailoredText, term),
    })),
  };
}

function toClaims(draft: TailoredDraft, base: BaseResume, warnings: string[]): Claim[] {
  const claims: Claim[] = [{ path: "headline", kind: "headline", ...draft.headline }];
  draft.summary.forEach((s, i) => claims.push({ path: `summary.${i}`, kind: "summary", ...s }));
  for (const [section, entries] of [["experience", base.experience], ["projects", base.projects]] as const) {
    for (const entry of entries) {
      const generated = draft[section].find((e) => e.entryId === entry.id);
      if (!generated && section === "projects") continue;
      if (!generated) warnings.push(`The model skipped "${entry.id}", so its original bullets were kept.`);
      const bullets = generated?.bullets ?? entry.bullets.map((b) => ({ text: b.text, sources: [b.id] }));
      bullets.forEach((b, i) => claims.push({ path: `${entry.id}.${i}`, kind: "bullet", owner: entry.id, ...b }));
    }
  }
  // Languages, degrees, and certifications are printed in their own sections.
  const listedElsewhere = (ids: string[]) => ids.length > 0 && ids.every((id) => /^(lang|edu|cert)\d+$/.test(id));
  const groups = draft.skills
    .map((g) => ({ ...g, skills: g.skills.filter((s) => !listedElsewhere(s.sources)) }))
    .filter((g) => g.skills.length);
  groups.forEach((g, i) => {
    if (g.name.trim()) {
      claims.push({ path: `skills.${i}.name`, kind: "group", text: g.name, sources: [...new Set(g.skills.flatMap((s) => s.sources))] });
    }
    g.skills.forEach((s, j) => claims.push({ path: `skills.${i}.${j}`, kind: "skill", ...s }));
  });
  return claims;
}

/** The user's own wording for a rejected claim, unless another claim already covers it. */
function originalOf(claim: Claim, sources: Map<string, Source>, kept: Claim[]): Claim | null {
  if (claim.kind !== "bullet" && claim.kind !== "skill" && claim.kind !== "headline") return null;
  const id = claim.kind === "headline"
    ? "headline"
    : claim.sources.find((s) => sources.get(s)?.kind === claim.kind && sources.get(s)?.owner === claim.owner);
  const source = id ? sources.get(id) : undefined;
  if (!id || !source || (claim.kind !== "headline" && kept.some((c) => c.kind === claim.kind && c.sources.includes(id)))) return null;
  return { ...claim, text: source.text, sources: [id] };
}

/** Builds the final resume. Employers, titles, dates, and contact details come from the base resume. */
function assemble(base: BaseResume, order: Claim[], passed: Map<string, Claim>, lang: Language) {
  const claims = order.flatMap((c) => passed.get(c.path) ?? []);
  const byOwner = (id: string) => claims.filter((c) => c.owner === id).map((c) => c.text);
  const summary = claims.filter((c) => c.kind === "summary").map((c) => c.text).join(" ");
  if (!summary && base.summary) claims.push({ path: "summary.0", kind: "summary", text: base.summary, sources: ["summary"] });
  const groupIds = [...new Set(claims.filter((c) => c.kind === "skill").map((c) => c.path.split(".")[1]!))];
  const resume: FinalResume = {
    lang,
    basics: { ...base.basics, headline: claims.find((c) => c.kind === "headline")?.text ?? "" },
    summary: summary || base.summary,
    experience: base.experience.map(({ id, bullets: _, ...e }) => ({ ...e, bullets: byOwner(id) })),
    projects: base.projects.flatMap(({ id, bullets: _, ...p }) => (byOwner(id).length ? [{ ...p, bullets: byOwner(id) }] : [])),
    skills: groupIds.map((g) => ({
      name: passed.get(`skills.${g}.name`)?.text ?? "",
      skills: claims.filter((c) => c.kind === "skill" && c.path.startsWith(`skills.${g}.`)).map((c) => c.text),
    })),
    education: base.education,
    certifications: base.certifications,
    languages: base.languages,
    custom: base.custom,
  };
  return { resume, claims };
}

/** Every visible value, in reading order. Also used to check the PDF. */
export function resumeValues(r: FinalResume): string[] {
  const { basics: b } = r;
  return [
    b.name, b.headline, b.email, b.phone, b.location, ...b.links, r.summary,
    ...r.experience.flatMap((e) => [e.title, e.start, e.end, e.employer, e.location, ...e.bullets]),
    ...r.projects.flatMap((p) => [p.name, p.start, p.end, p.link, ...p.bullets]),
    ...r.skills.flatMap((g) => [g.name, ...g.skills]),
    ...r.education.flatMap((e) => [e.degree, e.field, e.start, e.end, e.institution, ...e.details]),
    ...r.certifications.flatMap((c) => [c.name, c.issuer, c.date]),
    ...r.languages.flatMap((l) => [l.language, l.level]),
    ...r.custom.flatMap((c) => [c.title, ...c.bullets]),
  ].filter((v) => v.trim());
}
export const resumeText = (r: FinalResume) => resumeValues(r).join("\n");
