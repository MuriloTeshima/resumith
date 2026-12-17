import type { Claim, ExtractedResume, JobMatch, Language, ParsedResume, StepRecord, Tailored } from "@resumith/core";

export const STEPS = ["start", "check", "questions", "review", "pdf"] as const;
export type Step = (typeof STEPS)[number];

/** `from` holds the input that a result was made from. A result is reused while its input is unchanged. */
export type State = {
  step: Step;
  resume: string;
  job: string;
  context: string;
  lang: Language | "auto";
  pages: 1 | 2;
  parsed: (ParsedResume & { from: string }) | null;
  /** The parsed resume with the user's corrections. */
  facts: ExtractedResume | null;
  match: (JobMatch & { from: string }) | null;
  answers: Record<string, string>;
  tailored: (Tailored & { from: string }) | null;
  claims: Claim[];
  edited: string[];
  usage: StepRecord[];
};

export const emptyState = (example?: { resume: string; job: string }): State => ({
  step: "start", resume: example?.resume ?? "", job: example?.job ?? "", context: "", lang: "auto", pages: 1,
  parsed: null, facts: null, match: null, answers: {}, tailored: null, claims: [], edited: [], usage: [],
});

export const matchInput = (s: State) => ({
  resume: s.facts!, job: s.job, context: s.context, lang: s.lang === "auto" ? undefined : s.lang,
});
export const evidenceOf = (s: State) =>
  (s.match?.requirements ?? []).flatMap((r) =>
    r.question && s.answers[r.question]?.trim() ? [{ question: r.question, answer: s.answers[r.question]!.trim() }] : [],
  );
export const tailorInput = (s: State) => {
  const { from: _, ...match } = s.match!;
  return { resume: s.facts!, match, evidence: evidenceOf(s), context: s.context, pages: s.pages };
};

export const isCurrent = {
  parsed: (s: State) => s.parsed !== null && s.parsed.from === s.resume,
  match: (s: State) => s.facts !== null && s.match !== null && s.match.from === JSON.stringify(matchInput(s)),
  tailored: (s: State) => isCurrent.match(s) && s.tailored !== null && s.tailored.from === JSON.stringify(tailorInput(s)),
};

export function canOpen(s: State, step: Step): boolean {
  if (step === "start") return true;
  if (step === "check") return isCurrent.parsed(s);
  if (step === "questions") return isCurrent.parsed(s) && isCurrent.match(s);
  return isCurrent.parsed(s) && isCurrent.tailored(s);
}

// The tab keeps the work after a reload. Closing the tab deletes it.
const KEY = "resumith";
export function load(): State | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<State> | null;
    return saved ? { ...emptyState(), ...saved } : null;
  } catch {
    return null;
  }
}
export function save(state: State) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be full or disabled. The app still works without it.
  }
}
