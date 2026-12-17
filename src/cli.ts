import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { fakeResponses } from "../examples/fake-responses.ts";
import { anthropicClient } from "./llm/anthropic.ts";
import { fakeClient } from "./llm/fake.ts";
import { LlmError } from "./llm/types.ts";
import { pdfProblems, readPdf, renderPdf } from "./pdf/render.tsx";
import { ParseError, runPipeline } from "./pipeline.ts";
import { report } from "./report.ts";
import { Language } from "./schema.ts";

const USAGE = `Usage: pnpm m0 --resume <file> --job <file> [options]

  --resume <file>     Resume as .txt, .md, or .pdf
  --job <file>        Job posting as text
  --context <file>    Notes about the company or the role
  --evidence <file>   Extra facts about you, one per line
  --lang <en|pt-BR>   Output language (default: the posting's language)
  --pages <1|2>       Target length (default: 1)
  --out <folder>      Output folder (default: out)
  --accept-parse      Continue when parsed values do not match the resume text
  --fake              Run the bundled example with fixed responses, without a key`;

class UsageError extends Error {}

async function readInput(path: string): Promise<string> {
  const data = await readFile(path);
  if (!path.toLowerCase().endsWith(".pdf")) return data.toString("utf8");
  const { text } = await readPdf(new Uint8Array(data));
  if (text.trim().length < 50) throw new UsageError(`${path} has no readable text. It looks like a scan, so use a text file instead.`);
  return text;
}

async function main() {
  const { values: o } = parseArgs({
    options: {
      resume: { type: "string" }, job: { type: "string" }, context: { type: "string" }, evidence: { type: "string" },
      lang: { type: "string" }, pages: { type: "string", default: "1" }, out: { type: "string", default: "out" },
      "accept-parse": { type: "boolean" }, fake: { type: "boolean" }, help: { type: "boolean" },
    },
  });
  if (o.help) return console.log(USAGE);
  if (o.fake) {
    o.resume = "examples/resume-en.md";
    o.job = "examples/job-en.md";
  }
  if (!o.resume || !o.job) throw new UsageError(USAGE);
  if (o.pages !== "1" && o.pages !== "2") throw new UsageError("--pages must be 1 or 2.");
  const lang = o.lang === undefined ? undefined : Language.safeParse(o.lang);
  if (lang && !lang.success) throw new UsageError("--lang must be en or pt-BR.");

  const llm = o.fake ? fakeClient(fakeResponses) : anthropicClient();
  const job = await readInput(o.job);
  if (job.trim().length < 100) throw new UsageError("The job posting is too short.");
  if (!o.fake) console.log("The resume and posting will be sent to Anthropic.");
  const pages = o.pages === "1" ? 1 : 2;
  const result = await runPipeline(
    llm,
    {
      resume: await readInput(o.resume),
      job,
      context: o.context && (await readInput(o.context)),
      evidence: o.evidence ? (await readInput(o.evidence)).split("\n").map((l) => l.trim()).filter(Boolean) : [],
      lang: lang?.data,
      pages,
      acceptParse: o["accept-parse"],
    },
    (step) => console.log(`- ${step}`),
  );

  const pdf = await renderPdf(result.resume);
  const pageCount = (await readPdf(pdf)).pages.length;
  const problems = await pdfProblems(pdf, result.resume);
  await mkdir(o.out, { recursive: true });
  await writeFile(join(o.out, "resume.pdf"), pdf);
  await writeFile(join(o.out, "report.md"), report(result, { pages: pageCount, target: pages, problems }, llm.model));
  await writeFile(join(o.out, "result.json"), JSON.stringify(result, null, 2));
  console.log(
    `\n${join(o.out, "resume.pdf")}: ${pageCount} page(s), ${result.interventions.length} statement(s) corrected, ` +
      `${result.warnings.length + problems.length} warning(s).\nRead ${join(o.out, "report.md")} before you send it.`,
  );
}

main().catch((error: unknown) => {
  if (error instanceof ParseError) {
    console.error(`${error.message}\n${error.values.map((v) => `- ${v}`).join("\n")}\nUse --accept-parse if they are correct.`);
  } else if (error instanceof LlmError || error instanceof UsageError) console.error(error.message);
  else console.error(error);
  process.exitCode = 1;
});
