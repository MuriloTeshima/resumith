import type { PipelineResult } from "@resumith/core";

/** A plain-text stand-in for the review screen that the web app will have. */
export function report(r: PipelineResult, pdf: { pages: number; target: number; problems: string[] }, model: string): string {
  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "None.");
  const total = (k: "input" | "output" | "ms") => r.steps.reduce((n, s) => n + s[k], 0);
  const covered = (k: "base" | "tailored") => r.coverage.filter((c) => c[k]).length;
  const warnings = [...r.warnings, ...pdf.problems.map((p) => `PDF text: ${p}`)];
  if (pdf.pages > pdf.target) warnings.push(`The resume has ${pdf.pages} pages, and the target is ${pdf.target}.`);
  return `# ${[r.analysis.title, r.analysis.company].filter(Boolean).join(" at ") || "Tailored resume"}

## Warnings

${list(warnings)}

## Fact checks

${r.claims.length} statements in the resume, ${r.interventions.length} corrected.

${list(r.interventions.map((i) => `**${i.path}**, ${i.action}\n  - Rejected: ${i.rejected}\n  - Now: ${i.result ?? "(removed)"}\n  - Why: ${i.problems.join(" ")}`))}

## Requirements

${list(r.requirements.map((q) => `**${q.status}** (${q.importance}) ${q.text}${q.sources.length ? ` [${q.sources.join(", ")}]` : ""}`))}

## Questions

Answer these in a text file, one fact per line, and run again with \`--evidence <file>\`.

${list(r.requirements.filter((q) => q.question).map((q) => q.question))}

## Keyword coverage

Base resume: ${covered("base")} of ${r.coverage.length}. Tailored resume: ${covered("tailored")} of ${r.coverage.length}.

Not in the tailored resume: ${r.coverage.filter((c) => !c.tailored).map((c) => c.term).join(", ") || "none"}

## Left out of this version

${list(r.omitted.map((o) => `[${o.id}] ${o.text}`))}

## Statements and sources

${list(r.claims.map((c) => `${c.text} [${c.sources.join(", ")}]`))}

## Usage

Model: ${model}. Total: ${total("input")} input tokens, ${total("output")} output tokens, ${(total("ms") / 1000).toFixed(1)} s.

${list(r.steps.map((s) => `${s.step}: ${s.input} in, ${s.output} out, ${(s.ms / 1000).toFixed(1)} s`))}
`;
}
