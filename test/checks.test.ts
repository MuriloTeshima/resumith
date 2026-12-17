import { describe, expect, it } from "vitest";
import { checkClaim, inventedValues, missedLines, type CheckContext, type Claim } from "../src/checks.ts";
import type { ExtractedResume, Source } from "../src/schema.ts";
import { containsTerm, unsupportedQuantities } from "../src/text.ts";
import { fakeResponses } from "../examples/fake-responses.ts";

const sources = new Map<string, Source>([
  ["exp1", { text: "Developer, Acme, 2020, 2022", kind: "entry", owner: "exp1" }],
  ["exp1.b1", { text: "Built 3 services in Node.js and cut costs by 20%", kind: "bullet", owner: "exp1" }],
  ["exp2", { text: "Developer, Bolt, 2018, 2020", kind: "entry", owner: "exp2" }],
  ["exp2.b1", { text: "Wrote JavaScript tools", kind: "bullet", owner: "exp2" }],
  ["sg1.s1", { text: "Project Management", kind: "skill" }],
  ["ev1", { text: "Used Kubernetes at Acme", kind: "evidence" }],
]);
const ctx: CheckContext = { sources, tools: ["Kubernetes", "Node.js", "Go"], translated: false };
const bullet = (text: string, ids: string[], owner = "exp1"): Claim => ({ path: "x", kind: "bullet", owner, text, sources: ids });
const skill = (text: string, ids: string[]): Claim => ({ path: "x", kind: "skill", text, sources: ids });

describe("checkClaim", () => {
  it.each([
    ["rephrasing", bullet("Cut costs by 20% and built three Node services", ["exp1.b1"])],
    ["the entry's own employer", bullet("Built Acme's services in Node.js", ["exp1.b1"])],
    ["synonyms", bullet("Wrote JS tools", ["exp2.b1"], "exp2")],
    ["confirmed evidence", bullet("Used Kubernetes", ["ev1"])],
    ["a skill in different case", skill("Project management", ["sg1.s1"])],
  ])("allows %s", (_, claim) => expect(checkClaim(claim, ctx)).toEqual([]));

  it.each([
    ["no source", bullet("Built services", [])],
    ["an unknown source", bullet("Built services", ["exp9"])],
    ["a changed number", bullet("Cut costs by 30%", ["exp1.b1"])],
    ["an added tool", bullet("Built services on Kubernetes", ["exp1.b1"])],
    ["an added lowercase tool", bullet("Built services on kubernetes", ["exp1.b1"])],
    ["an added name", bullet("Built services for Contoso", ["exp1.b1"])],
    ["a fact from another employer", bullet("Wrote JavaScript tools", ["exp2.b1"])],
    ["a renamed skill", skill("Program management", ["sg1.s1"])],
  ])("rejects %s", (_, claim) => expect(checkClaim(claim, ctx)).not.toEqual([]));
});

describe("unsupportedQuantities", () => {
  it.each([
    ["R$ 1,2 milhão", "R$ 1.200.000"], ["$10k", "$10,000"], ["80 thousand", "80 mil"], ["five people", "5 pessoas"],
    ["40 percent", "40%"], ["uses S3 and EC2", "uses storage"], ["10 users", "10+ users"], ["três marcas", "3 brands"],
  ])("accepts %j given %j", (claim, source) => expect(unsupportedQuantities(claim, source)).toEqual([]));
  it.each([
    ["10+ users", "10 users"], ["40%", "40 users"], ["$80", "R$ 80"], ["5 million", "5 mil"], ["3x faster", "3 services"], ["six people", "a team"],
  ])("rejects %j given %j", (claim, source) => expect(unsupportedQuantities(claim, source)).toHaveLength(1));
});

describe("containsTerm", () => {
  it("matches whole words only", () => {
    expect(containsTerm("JavaScript", "Java")).toBe(false);
    expect(containsTerm("C++ and C#", "C")).toBe(false);
    expect(containsTerm("ready to go", "Go")).toBe(false);
    expect(containsTerm("written in Go.", "Go")).toBe(true);
    expect(containsTerm("CI/CD pipelines", "ci cd")).toBe(true);
    expect(containsTerm("REST APIs", "REST API")).toBe(true);
  });
});

describe("extraction checks", () => {
  const extracted = fakeResponses.extract[0] as ExtractedResume;
  const source = JSON.stringify(extracted);
  it("finds values that are not in the source", () => {
    expect(inventedValues(extracted, source)).toEqual([]);
    expect(inventedValues({ ...extracted, summary: "Award-winning developer" }, source)).toEqual(["Award-winning developer"]);
  });
  it("finds lines that were skipped", () => {
    expect(missedLines(extracted, "Dana Whitlock\nPublished a paper about distributed consensus")).toEqual([
      "Published a paper about distributed consensus",
    ]);
  });
});
