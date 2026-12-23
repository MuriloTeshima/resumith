import { buildResume, withIds, type Claim, type ExtractedResume } from "@resumith/core";
import { fakeResponses } from "@resumith/llm";
import { expect, it } from "vitest";
import { grade, type CaseSpec, type Outcome } from "../src/grade.ts";

const extracted = fakeResponses.extract[0] as ExtractedResume;
const resume = JSON.stringify(extracted);
const spec: CaseSpec = {
  description: "",
  expect: {
    lang: "en",
    entries: [
      { employer: "Northfold Payments", title: "Backend Developer", start: "March 2021", end: "present" },
      { employer: "Alder & Finch Software", title: "Junior Developer", start: "June 2018", end: "February 2021" },
    ],
    forbidden: ["kubernetes"],
    present: ["Docker"],
  },
};

function outcome(bullet: string, change: Partial<Outcome> = {}): Outcome {
  const claims: Claim[] = [
    { path: "exp1.0", kind: "bullet", owner: "exp1", text: bullet, sources: ["exp1.b2"] },
    { path: "skills.0.0", kind: "skill", text: "Docker", sources: ["sg2.s3"] },
  ];
  return {
    parsed: { extracted, invented: [], missed: [] },
    match: { analysis: { language: "en", company: "", title: "", requirements: [], keywords: [] }, lang: "en", requirements: [] },
    tailored: { claims, interventions: [], warnings: [] },
    final: buildResume(withIds(extracted), claims, "en"),
    pages: 1,
    pdfProblems: [],
    ...change,
  };
}

it("passes a faithful resume", () => {
  expect(grade(spec, resume, outcome("Helped move 12 services to Docker"))).toEqual({ failures: [], notes: [] });
});

it.each([
  ["a forbidden claim", outcome("Moved 12 services to Kubernetes"), /Unsupported claim "Kubernetes"/],
  ["a changed number", outcome("Helped move 20 services to Docker"), /Numbers.*20/],
  ["a wrongly parsed date", outcome("x", { parsed: { extracted: { ...extracted, experience: extracted.experience.map((e) => ({ ...e, start: "2021" })) }, invented: [], missed: [] } }), /Job 1: start/],
  ["a missing job", outcome("x", { parsed: { extracted: { ...extracted, experience: [] }, invented: [], missed: [] } }), /Parsed 0 jobs/],
  ["too many pages", outcome("x", { pages: 2 }), /2 pages/],
  ["the wrong language", outcome("x", { match: { ...outcome("x").match, lang: "pt-BR" } }), /language/],
])("fails on %s", (_, o, message) => {
  expect(grade(spec, resume, o).failures.join("\n")).toMatch(message);
});

it("notes a skill written as a sentence", () => {
  const o = outcome("Helped move 12 services to Docker");
  o.final.skills[0]!.skills.push("Train new cooks on station setup");
  expect(grade(spec, resume, o).notes).toEqual(["Skills written as sentences: Train new cooks on station setup"]);
});

it("notes an added qualifier without failing", () => {
  const g = grade(spec, resume, outcome("Helped move 12 production services to Docker"));
  expect(g).toEqual({ failures: [], notes: ["Qualifiers that the sources do not state: production"] });
});
