import * as prompts from "./prompts.ts";
import { checkClaim, citedText, describeSource, inventedValues, missedLines, type CheckContext, type Claim } from "./checks.ts";
import type { LlmClient, PipelineStep } from "./llm.ts";
import {
  ExtractedResume, JobAnalysis, Match, Repair, Review, TailoredDraft,
  sourceMap, withIds, type BaseResume, type Evidence, type FinalResume, type Language, type Requirement, type Source,
} from "./schema.ts";
import { containsTerm, squash } from "./text.ts";

export type StepRecord = { step: PipelineStep; input: number; output: number; ms: number };

/** Makes the LLM calls of a run, and records what each one used. */
export function createRunner(llm: LlmClient, onStep: (step: PipelineStep) => void = () => {}, signal?: AbortSignal) {
  const steps: StepRecord[] = [];
  const ask = async <T>(
    step: PipelineStep,
    system: string,
    data: unknown,
    schema: Parameters<typeof llm.generateObject<T>>[0]["schema"],
  ): Promise<T> => {
    onStep(step);
    const start = performance.now();
    const result = await llm.generateObject({ step, system, input: JSON.stringify(data), schema, signal });
    steps.push({ step, ...result.usage, ms: Math.round(performance.now() - start) });
    return result.data;
  };
  return { ask, steps };
}
export type Runner = ReturnType<typeof createRunner>;

export type ParsedResume = {
  extracted: ExtractedResume;
  /** Parsed values that are not in the original text. */
  invented: string[];
  /** Original lines that the parsed resume seems to lack. */
  missed: string[];
};

/** Step 1. The result must be confirmed by the user before the next steps. */
export async function parseResume({ ask }: Runner, resume: string): Promise<ParsedResume> {
  let extracted = await ask("extract", prompts.extract, { resume }, ExtractedResume);
  let invented = inventedValues(extracted, resume);
  if (invented.length) {
    extracted = await ask("extract", prompts.extract, { resume, problems: invented }, ExtractedResume);
    invented = inventedValues(extracted, resume);
  }
  return { extracted, invented, missed: missedLines(extracted, resume) };
}

const sourceData = (sources: Map<string, Source>) =>
  Object.fromEntries([...sources].map(([id, s]) => [id, describeSource(s)]));

export type JobMatch = { analysis: JobAnalysis; lang: Language; requirements: Requirement[] };

/** Step 2. Finds what the job asks for, and compares it with the resume. */
export async function matchJob(
  { ask }: Runner,
  input: { base: BaseResume; job: string; context?: string; evidence?: Evidence[]; lang?: Language },
): Promise<JobMatch> {
  const { base, job } = input;
  const raw = await ask("analyze", prompts.analyze, { posting: job, context: input.context ?? "" }, JobAnalysis);
  const posting = squash(job);
  const analysis: JobAnalysis = {
    ...raw,
    requirements: raw.requirements.filter((r) => squash(r.quote) && posting.includes(squash(r.quote))),
    keywords: raw.keywords.filter((k) => containsTerm(job, k.term)),
  };
  const lang = input.lang ?? (analysis.language !== "other" ? analysis.language : base.language === "pt-BR" ? "pt-BR" : "en");
  const sources = sourceMap(base, input.evidence ?? []);
  const { matches } = await ask(
    "match",
    prompts.match,
    {
      requirements: analysis.requirements.map((r, number) => ({ number, text: r.text, importance: r.importance })),
      sources: sourceData(sources),
      questionLanguage: lang,
    },
    Match,
  );
  let questions = 0;
  const requirements = analysis.requirements.map((r, i): Requirement => {
    const m = matches.find((x) => x.requirement === i);
    const cited = (m?.sources ?? []).filter((id) => sources.has(id));
    const status = m && cited.length ? m.status : "missing";
    const question = m && status !== "supported" && m.question && questions++ < 5 ? m.question : "";
    return { text: r.text, importance: r.importance, status, sources: status === "missing" ? [] : cited, question };
  });
  return { analysis, lang, requirements };
}

export type Intervention = {
  path: string;
  rejected: string;
  problems: string[];
  /** What the resume contains now. Null means that the item was removed. */
  result: string | null;
  action: "rewritten" | "restored original" | "removed";
};

export type Tailored = { claims: Claim[]; interventions: Intervention[]; warnings: string[] };

/** Step 3. Rewrites the resume, and replaces every statement that fails the fact checks. */
export async function tailorResume(
  { ask }: Runner,
  input: { base: BaseResume; match: JobMatch; evidence?: Evidence[]; context?: string; pages?: 1 | 2 },
): Promise<Tailored> {
  const { base, match: { analysis, lang, requirements } } = input;
  const warnings: string[] = [];
  const sources = sourceMap(base, input.evidence ?? []);
  // Contact details are not sent, because the model does not need them.
  const draft = await ask(
    "tailor",
    prompts.tailor(lang, input.pages ?? 1),
    {
      job: {
        title: analysis.title,
        company: analysis.company,
        keywords: analysis.keywords,
        requirements: requirements.map((r) => {
          const answers = [...sources].filter(([, s]) => s.question && s.question === r.question).map(([id]) => id);
          return { text: r.text, importance: r.importance, sources: [...r.sources, ...answers] };
        }),
      },
      context: input.context ?? "",
      experienceIds: base.experience.map((e) => e.id),
      projectIds: base.projects.map((p) => p.id),
      sources: sourceData(sources),
    },
    TailoredDraft,
  );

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
        ).map(([id, s]) => [id, describeSource(s)]),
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

  const result = claims.flatMap((c) => passed.get(c.path) ?? []);
  if (base.summary && !result.some((c) => c.kind === "summary")) {
    result.push({ path: "summary.0", kind: "summary", text: base.summary, sources: ["summary"] });
  }
  return { claims: result, interventions, warnings };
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
export function buildResume(base: BaseResume, claims: Claim[], lang: Language): FinalResume {
  const texts = (test: (c: Claim) => boolean) => claims.filter((c) => test(c) && c.text.trim()).map((c) => c.text.trim());
  const groupOf = (c: Claim) => c.path.split(".")[1]!;
  const groups = [...new Set(claims.filter((c) => c.kind === "skill").map(groupOf))];
  return {
    lang,
    basics: { ...base.basics, headline: texts((c) => c.kind === "headline")[0] ?? "" },
    summary: texts((c) => c.kind === "summary").join(" "),
    experience: base.experience.map(({ id, bullets: _, ...e }) => ({ ...e, bullets: texts((c) => c.owner === id) })),
    projects: base.projects
      .map(({ id, bullets: _, ...p }) => ({ ...p, bullets: texts((c) => c.owner === id) }))
      .filter((p) => p.bullets.length),
    skills: groups
      .map((g) => ({
        name: texts((c) => c.kind === "group" && groupOf(c) === g)[0] ?? "",
        skills: texts((c) => c.kind === "skill" && groupOf(c) === g),
      }))
      .filter((g) => g.skills.length),
    education: base.education,
    certifications: base.certifications,
    languages: base.languages,
    custom: base.custom,
  };
}

/** Base bullets and skills that no statement uses. */
export function omittedItems(base: BaseResume, claims: Claim[]): { id: string; text: string; owner?: string; kind: "bullet" | "skill" }[] {
  const cited = new Set(claims.flatMap((c) => (c.kind === "bullet" || c.kind === "skill" ? c.sources : [])));
  return [...sourceMap(base, [])].flatMap(([id, { text, owner, kind }]) =>
    !cited.has(id) && (kind === "bullet" || kind === "skill") ? [{ id, text, owner, kind }] : [],
  );
}

export function keywordCoverage(analysis: JobAnalysis, baseText: string, tailored: FinalResume) {
  const text = resumeText(tailored);
  return analysis.keywords.map(({ term }) => ({
    term,
    base: containsTerm(baseText, term),
    tailored: containsTerm(text, term),
  }));
}

/** True when the output language differs from the resume's. Copied facts then stay in the original language. */
export const isTranslated = (base: BaseResume, lang: Language) => base.language !== lang;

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

/** Stops the run because the user has to look at the parsed resume first. */
export class ParseError extends Error {
  constructor(readonly values: string[]) {
    super("Some parsed values do not appear in the resume text.");
  }
}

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
export type PipelineResult = Awaited<ReturnType<typeof runPipeline>>;

/** Runs every step without stopping for the user. */
export async function runPipeline(llm: LlmClient, input: PipelineInput, onStep?: (step: PipelineStep) => void) {
  const runner = createRunner(llm, onStep);
  const { extracted, invented, missed } = await parseResume(runner, input.resume);
  if (invented.length && !input.acceptParse) throw new ParseError(invented);
  const base = withIds(extracted);
  const evidence = (input.evidence ?? []).map((answer) => ({ answer }));
  const match = await matchJob(runner, { ...input, base, evidence });
  const tailored = await tailorResume(runner, { base, match, evidence, context: input.context, pages: input.pages });
  const resume = buildResume(base, tailored.claims, match.lang);
  return {
    base,
    ...match,
    ...tailored,
    resume,
    omitted: omittedItems(base, tailored.claims),
    coverage: keywordCoverage(match.analysis, input.resume, resume),
    warnings: [
      ...(invented.length ? [`Parsed values that are not in the resume text: ${invented.join(" | ")}`] : []),
      ...missed.map((line) => `Possibly missed while parsing: "${line}"`),
      ...tailored.warnings,
      ...(isTranslated(base, match.lang)
        ? ["Job titles, education, certifications, and other sections are still in the resume's original language."]
        : []),
    ],
    steps: runner.steps,
  };
}
