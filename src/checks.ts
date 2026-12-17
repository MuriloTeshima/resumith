import { containsTerm, nameLike, squash, tokens, unsupportedQuantities } from "./text.ts";
import type { ExtractedResume, Source } from "./schema.ts";

export type Claim = {
  path: string;
  kind: "headline" | "summary" | "bullet" | "skill" | "group";
  /** The job or project a bullet appears under. */
  owner?: string;
  text: string;
  sources: string[];
};

export type CheckContext = {
  sources: Map<string, Source>;
  /** Tools named in the posting or the resume. */
  tools: string[];
  /** True when the output language differs from the resume's language. */
  translated: boolean;
};

export function citedText(claim: Claim, sources: Map<string, Source>): string {
  const ids = new Set(claim.sources);
  if (claim.owner) ids.add(claim.owner);
  return [...ids].flatMap((id) => sources.get(id)?.text ?? []).join("\n");
}

/** Returns the reasons a claim is not supported by the sources it cites. */
export function checkClaim(claim: Claim, ctx: CheckContext): string[] {
  const problems: string[] = [];
  if (!claim.text.trim()) return ["The text is empty."];
  if (claim.sources.length === 0) return ["It cites no source."];
  const unknown = claim.sources.filter((id) => !ctx.sources.has(id));
  if (unknown.length) return [`It cites sources that do not exist: ${unknown.join(", ")}.`];

  if (claim.owner) {
    // A true fact under the wrong employer is still a false statement.
    const foreign = claim.sources.filter((id) => {
      const s = ctx.sources.get(id)!;
      return s.kind !== "evidence" && s.owner !== claim.owner;
    });
    if (foreign.length) problems.push(`It uses facts from outside ${claim.owner}: ${foreign.join(", ")}.`);
  }

  const cited = citedText(claim, ctx.sources);
  const numbers = unsupportedQuantities(claim.text, cited);
  if (numbers.length) problems.push(`These numbers are not in the cited sources: ${numbers.join(", ")}.`);

  const names = new Set(ctx.tools.filter((t) => containsTerm(claim.text, t) && !containsTerm(cited, t)));
  const known = new Set(tokens(cited));
  // Headlines, skills, and group names are often in title case, so only unmistakable names count there.
  const strictOnly = ctx.translated || claim.kind !== "bullet" && claim.kind !== "summary";
  for (const name of nameLike(claim.text, strictOnly)) {
    if (!tokens(name).every((t) => known.has(t))) names.add(name);
  }
  if (claim.kind === "skill" && !ctx.translated && !tokens(claim.text).every((t) => known.has(t))) {
    names.add(claim.text);
  }
  if (names.size) problems.push(`These names are not in the cited sources: ${[...names].join(", ")}.`);
  return problems;
}

/** Extracted values that do not appear in the original text. */
export function inventedValues(resume: ExtractedResume, source: string): string[] {
  const haystack = squash(source);
  const { language: _, ...fields } = resume;
  const leaves = (v: unknown): string[] =>
    typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(leaves) : [];
  return leaves(fields).filter((v) => squash(v) && !haystack.includes(squash(v)));
}

/** Lines of the original text that the extraction seems to have missed. */
export function missedLines(resume: ExtractedResume, source: string): string[] {
  const known = new Set(tokens(JSON.stringify(resume).replace(/\\[nt"]/g, " ")));
  return source
    .split("\n")
    .map((l) => l.trim())
    .filter((line) => {
      const words = tokens(line);
      const heading = line.startsWith("#") || (words.length <= 3 && !/[\d@]/.test(line));
      return words.length > 0 && !heading && words.filter((w) => known.has(w)).length / words.length < 0.6;
    });
}
