import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeResponses } from "../examples/fake-responses.ts";
import { fakeClient } from "../src/llm/fake.ts";
import { ParseError, resumeText, runPipeline } from "../src/pipeline.ts";

let resume: string;
let job: string;
beforeEach(async () => {
  resume = await readFile("examples/resume-en.md", "utf8");
  job = await readFile("examples/job-en.md", "utf8");
});

describe("runPipeline", () => {
  it("keeps every planted fabrication out of the resume", async () => {
    const r = await runPipeline(fakeClient(fakeResponses), { resume, job });
    const text = resumeText(r.resume);
    expect(text).not.toMatch(/Kubernetes|90%|8 years|Led/);
    expect(r.interventions).toHaveLength(5);
    expect(text).toContain("Helped the platform team move 12 services to Docker");
    expect(text).toContain("On call for the payments service one week per month");
  });

  it("copies employers, titles, and dates from the base resume", async () => {
    const r = await runPipeline(fakeClient(fakeResponses), { resume, job });
    expect(r.resume.experience.map((e) => [e.employer, e.title, e.start, e.end])).toEqual([
      ["Northfold Payments", "Backend Developer", "March 2021", "Present"],
      ["Alder & Finch Software", "Junior Developer", "June 2018", "February 2021"],
    ]);
  });

  it("sends contact details only to the extraction step", async () => {
    const llm = fakeClient(fakeResponses);
    await runPipeline(llm, { resume, job });
    expect(llm.inputs[0]).toContain("dana.whitlock@example.com");
    for (const input of llm.inputs.slice(1)) expect(input).not.toMatch(/dana|555 0142/i);
  });

  it("stops when parsing invents a value twice", async () => {
    const bad = structuredClone(fakeResponses.extract[0]!);
    bad.experience[0]!.start = "January 2021";
    const llm = fakeClient({ ...fakeResponses, extract: [bad, bad] });
    await expect(runPipeline(llm, { resume, job })).rejects.toThrow(ParseError);
  });

  it("rejects a statement when the reviewer gives no verdict", async () => {
    const llm = fakeClient({ ...fakeResponses, review: [{ verdicts: [] }, { verdicts: [] }] });
    const r = await runPipeline(llm, { resume, job });
    expect(r.interventions.map((i) => i.path)).toContain("exp1.0");
  });

  it("does not repeat education or languages under skills", async () => {
    const draft = structuredClone(fakeResponses.tailor[0]!);
    draft.skills.push({ name: "Degrees", skills: [{ text: "Computer Science", sources: ["edu1"] }] });
    const r = await runPipeline(fakeClient({ ...fakeResponses, tailor: [draft] }), { resume, job });
    expect(r.resume.skills.map((g) => g.name)).toEqual(["Backend"]);
  });

  it("ignores requirements that are not quoted from the posting", async () => {
    const analysis = structuredClone(fakeResponses.analyze[0]!);
    analysis.requirements[3]!.quote = "Must own a yacht";
    const r = await runPipeline(fakeClient({ ...fakeResponses, analyze: [analysis] }), { resume, job });
    expect(r.requirements).toHaveLength(3);
  });
});
