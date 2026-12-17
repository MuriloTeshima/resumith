import { z } from "zod";

export const Language = z.enum(["en", "pt-BR"]);
export type Language = z.infer<typeof Language>;
const DetectedLanguage = z.enum(["en", "pt-BR", "other"]);

/** What the model returns when it reads a resume. Missing values are empty strings. */
export const ExtractedResume = z.object({
  language: DetectedLanguage,
  basics: z.object({
    name: z.string(),
    headline: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    links: z.array(z.string()),
  }),
  summary: z.string(),
  experience: z.array(
    z.object({
      employer: z.string(),
      title: z.string(),
      location: z.string(),
      start: z.string(),
      end: z.string(),
      bullets: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      link: z.string(),
      start: z.string(),
      end: z.string(),
      bullets: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string(),
      field: z.string(),
      start: z.string(),
      end: z.string(),
      details: z.array(z.string()),
    }),
  ),
  skills: z.array(z.object({ name: z.string(), skills: z.array(z.string()) })),
  certifications: z.array(z.object({ name: z.string(), issuer: z.string(), date: z.string() })),
  languages: z.array(z.object({ language: z.string(), level: z.string() })),
  custom: z.array(z.object({ title: z.string(), bullets: z.array(z.string()) })),
});
export type ExtractedResume = z.infer<typeof ExtractedResume>;

export type Item = { id: string; text: string };
type WithIds<T, B extends string> = Omit<T, B> & { id: string } & { [K in B]: Item[] };
export type BaseResume = Omit<ExtractedResume, "experience" | "projects" | "skills"> & {
  experience: WithIds<ExtractedResume["experience"][number], "bullets">[];
  projects: WithIds<ExtractedResume["projects"][number], "bullets">[];
  skills: WithIds<ExtractedResume["skills"][number], "skills">[];
};

/** IDs are assigned by code, so the model cannot influence them. */
export function withIds(r: ExtractedResume): BaseResume {
  const items = (texts: string[], prefix: string) =>
    texts.map((text, i) => ({ id: `${prefix}${i + 1}`, text }));
  return {
    ...r,
    experience: r.experience.map((e, i) => ({ ...e, id: `exp${i + 1}`, bullets: items(e.bullets, `exp${i + 1}.b`) })),
    projects: r.projects.map((p, i) => ({ ...p, id: `proj${i + 1}`, bullets: items(p.bullets, `proj${i + 1}.b`) })),
    skills: r.skills.map((g, i) => ({ ...g, id: `sg${i + 1}`, skills: items(g.skills, `sg${i + 1}.s`) })),
  };
}

export type SourceKind = "entry" | "bullet" | "skill" | "evidence" | "other";
/** `owner` is the job or project that a fact belongs to. */
export type Source = {
  text: string;
  kind: SourceKind;
  owner?: string;
  /** The question that an answer replies to. It gives context but states no fact. */
  question?: string;
};
export const Evidence = z.object({ question: z.string().optional(), answer: z.string() });
export type Evidence = z.infer<typeof Evidence>;

/** "No" to "Have you used Kubernetes?" must not become a source that mentions Kubernetes. */
const REFUSAL = /^(no|nope|never|none|n\/a|não|nao|nunca|nenhum|nenhuma)\b[\s.,!]*(i have not|i haven't|not yet|ainda não|não tenho)?[\s.!]*$/i;

const join = (...parts: string[]) => parts.filter(Boolean).join(", ");

/** Everything a generated claim may cite. */
export function sourceMap(base: BaseResume, evidence: Evidence[]): Map<string, Source> {
  const m = new Map<string, Source>();
  const add = (id: string, text: string, kind: SourceKind, owner?: string) => {
    if (text.trim()) m.set(id, { text, kind, owner });
  };
  add("headline", base.basics.headline, "other");
  add("summary", base.summary, "other");
  for (const e of base.experience) {
    add(e.id, join(e.title, e.employer, e.location, e.start, e.end), "entry", e.id);
    for (const b of e.bullets) add(b.id, b.text, "bullet", e.id);
  }
  for (const p of base.projects) {
    add(p.id, join(p.name, p.link, p.start, p.end), "entry", p.id);
    for (const b of p.bullets) add(b.id, b.text, "bullet", p.id);
  }
  for (const g of base.skills) for (const s of g.skills) add(s.id, s.text, "skill");
  base.education.forEach((e, i) =>
    add(`edu${i + 1}`, join(e.degree, e.field, e.institution, e.start, e.end, ...e.details), "other"));
  base.certifications.forEach((c, i) => add(`cert${i + 1}`, join(c.name, c.issuer, c.date), "other"));
  base.languages.forEach((l, i) => add(`lang${i + 1}`, join(l.language, l.level), "other"));
  base.custom.forEach((c, i) => add(`custom${i + 1}`, join(c.title, ...c.bullets), "other"));
  evidence.forEach(({ question, answer }, i) => {
    const text = answer.trim();
    if (text && !REFUSAL.test(text)) m.set(`ev${i + 1}`, { text, kind: "evidence", question });
  });
  return m;
}

export const JobAnalysis = z.object({
  language: DetectedLanguage,
  company: z.string(),
  title: z.string(),
  requirements: z.array(
    z.object({ text: z.string(), quote: z.string(), importance: z.enum(["required", "preferred"]) }),
  ),
  keywords: z.array(z.object({ term: z.string(), kind: z.enum(["tool", "concept"]) })),
});
export type JobAnalysis = z.infer<typeof JobAnalysis>;

export const Match = z.object({
  matches: z.array(
    z.object({
      requirement: z.number().int(),
      status: z.enum(["supported", "partial", "missing"]),
      sources: z.array(z.string()),
      question: z.string(),
    }),
  ),
});
export type Match = z.infer<typeof Match>;

const Generated = z.object({ text: z.string(), sources: z.array(z.string()) });
const GeneratedEntry = z.object({ entryId: z.string(), bullets: z.array(Generated) });
/** The model never returns employers, titles, dates, education, or contact details. */
export const TailoredDraft = z.object({
  headline: Generated,
  summary: z.array(Generated),
  experience: z.array(GeneratedEntry),
  projects: z.array(GeneratedEntry),
  skills: z.array(z.object({ name: z.string(), skills: z.array(Generated) })),
});
export type TailoredDraft = z.infer<typeof TailoredDraft>;

export const Review = z.object({
  verdicts: z.array(
    z.object({ path: z.string(), verdict: z.enum(["supported", "overstated", "unsupported"]), reason: z.string() }),
  ),
});

export const Repair = z.object({
  items: z.array(z.object({ path: z.string(), text: z.string(), sources: z.array(z.string()) })),
});

export const Requirement = z.object({
  text: z.string(),
  importance: z.enum(["required", "preferred"]),
  status: z.enum(["supported", "partial", "missing"]),
  sources: z.array(z.string()),
  question: z.string(),
});
export type Requirement = z.infer<typeof Requirement>;

/** The only input a PDF template receives. */
export type FinalResume = Pick<
  ExtractedResume,
  "basics" | "summary" | "experience" | "projects" | "education" | "skills" | "certifications" | "languages" | "custom"
> & { lang: Language };
