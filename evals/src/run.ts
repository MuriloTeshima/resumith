import {
  buildResume, createRunner, keywordCoverage, LlmError, matchJob, parseResume, tailorResume, withIds,
  type StepRecord,
} from "@resumith/core";
import { readPdf } from "@resumith/documents";
import { anthropicClient } from "@resumith/llm";
import { pdfProblems, renderPdf } from "@resumith/templates";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { CaseSpec, grade, type Grade } from "./grade.ts";

const CASES = join(import.meta.dirname, "../cases");
/** US dollars per million tokens: [input, output]. Checked on 2026-11-03. */
const PRICES: Record<string, [number, number]> = { "claude-opus-5-5": [4, 20] };

type Result = {
  name: string;
  description: string;
  error?: string;
  grade?: Grade;
  interventions: number;
  coverage: string;
  steps: StepRecord[];
};

async function runCase(name: string, out: string): Promise<Result> {
  const dir = join(CASES, name);
  const spec = CaseSpec.parse(JSON.parse(await readFile(join(dir, "case.json"), "utf8")));
  const resume = await readFile(join(dir, "resume.md"), "utf8");
  const job = await readFile(join(dir, "job.md"), "utf8");
  const runner = createRunner(anthropicClient());
  const result: Result = { name, description: spec.description, interventions: 0, coverage: "", steps: runner.steps };
  try {
    const parsed = await parseResume(runner, resume);
    const base = withIds(parsed.extracted);
    const { evidence, context, pages } = spec;
    const match = await matchJob(runner, { base, job, context, evidence, lang: spec.lang });
    const tailored = await tailorResume(runner, { base, match, evidence, context, pages });
    const final = buildResume(base, tailored.claims, match.lang);
    const pdf = await renderPdf(final);
    const outcome = { parsed, match, tailored, final, pages: (await readPdf(pdf)).pages.length, pdfProblems: await pdfProblems(pdf, final) };
    const coverage = keywordCoverage(match.analysis, resume, final);
    result.grade = grade(spec, resume, outcome);
    result.interventions = tailored.interventions.length;
    result.coverage = `${coverage.filter((k) => k.base).length} → ${coverage.filter((k) => k.tailored).length} of ${coverage.length}`;
    await mkdir(join(out, name), { recursive: true });
    await writeFile(join(out, name, "resume.pdf"), pdf);
    await writeFile(join(out, name, "result.json"), JSON.stringify({ ...outcome, grade: result.grade }, null, 2));
  } catch (error) {
    if (!(error instanceof LlmError)) console.error(error);
    result.error = error instanceof Error ? error.message : String(error);
  }
  return result;
}

function summary(results: Result[], model: string): string {
  const passed = results.filter((r) => r.grade && !r.grade.failures.length);
  const sum = (key: "input" | "output" | "ms") => results.reduce((n, r) => n + r.steps.reduce((m, s) => m + s[key], 0), 0);
  const seconds = results.map((r) => r.steps.reduce((m, s) => m + s.ms, 0) / 1000).sort((a, b) => a - b);
  const price = PRICES[model];
  const cost = price ? ` Estimated cost: US$ ${((sum("input") * price[0] + sum("output") * price[1]) / 1e6).toFixed(2)}, at list prices checked on 2026-11-03.` : "";
  const status = (r: Result) => (r.error ? "Error" : r.grade!.failures.length ? "Fail" : "Pass");
  const details = (title: string, pick: (r: Result) => string[]) => {
    const rows = results.filter((r) => pick(r).length);
    return rows.length ? `## ${title}\n\n${rows.map((r) => `**${r.name}**\n${pick(r).map((line) => `- ${line}`).join("\n")}`).join("\n\n")}\n\n` : "";
  };
  return `# Eval results: ${model}

${passed.length} of ${results.length} cases passed. ${results.reduce((n, r) => n + r.interventions, 0)} statements were corrected by the fact checks before the output.

Median time per resume: ${seconds[Math.floor(seconds.length / 2)]?.toFixed(0)} s. Tokens: ${sum("input").toLocaleString("en")} input, ${sum("output").toLocaleString("en")} output.${cost}

A case passes when the resume is parsed correctly, the output has no unsupported claim or number that the case lists, and the PDF is complete and within the page target. Keyword counts are for the original and the tailored resume. See [the README](../README.md) for what the measures cover and what they miss.

| Case | Result | Corrected | Keywords | Seconds |
| --- | --- | --- | --- | --- |
${results.map((r) => `| ${r.name} | ${status(r)} | ${r.interventions} | ${r.coverage} | ${(r.steps.reduce((m, s) => m + s.ms, 0) / 1000).toFixed(0)} |`).join("\n")}

${details("Failures", (r) => (r.error ? [`The run stopped: ${r.error}`] : r.grade!.failures))}${details("Notes", (r) => r.grade?.notes ?? [])}`;
}

const { values: o } = parseArgs({
  options: { only: { type: "string" }, concurrency: { type: "string", default: "4" }, out: { type: "string" } },
});
const names = (await readdir(CASES)).filter((n) => !n.startsWith(".") && (!o.only || o.only.split(",").some((part) => n.includes(part)))).sort();
const out = o.out ?? join("out/evals", new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-"));
const model = anthropicClient().model;
console.log(`Running ${names.length} cases with ${model}. Each one sends a fictional resume and posting to Anthropic.`);

const results: Result[] = [];
const queue = [...names];
await Promise.all(
  Array.from({ length: Number(o.concurrency) }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const result = await runCase(name, out);
      results.push(result);
      console.log(`${result.error ? "error" : result.grade!.failures.length ? "FAIL " : "pass "} ${name}`);
    }
  }),
);
results.sort((a, b) => a.name.localeCompare(b.name));
await mkdir(out, { recursive: true });
await writeFile(join(out, "summary.md"), summary(results, model));
console.log(`\nWrote ${join(out, "summary.md")}`);
if (results.some((r) => r.error || r.grade!.failures.length)) process.exitCode = 1;
