import { writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { pdfProblems, readPdf, renderPdf } from "../src/pdf/render.tsx";
import type { FinalResume } from "../src/schema.ts";
import { squash } from "../src/text.ts";

const COPY = {
  en: { title: "Operations Coordinator", bullet: "Coordinated the delivery schedule with suppliers, reviewed invoices, and kept a record of every exception for the finance team", section: "Experience" },
  "pt-BR": { title: "Coordenação de Operações", bullet: "Organizei a programação de entregas com fornecedores, conferi notas fiscais e mantive o histórico de exceções à disposição da área financeira", section: "Experiência" },
};

function sample(lang: "en" | "pt-BR", jobs: number, bullets: number): FinalResume {
  const c = COPY[lang];
  return {
    lang,
    basics: { name: "João Conceição Araújo", headline: c.title, email: "joao@example.com", phone: "+55 41 5550 0100", location: "Curitiba", links: ["https://example.com/joao"] },
    summary: `${c.bullet}.`,
    experience: Array.from({ length: jobs }, (_, i) => ({
      employer: `Employer ${i + 1}`, title: `${c.title} ${i + 1}`, location: "São Paulo", start: `${2020 - i}`, end: `${2021 - i}`,
      bullets: Array.from({ length: bullets }, (_, j) => `${c.bullet} (${i + 1}.${j + 1})`),
    })),
    projects: [],
    education: [{ institution: "Universidade Exemplo", degree: "BSc", field: "Administração", start: "2008", end: "2012", details: [] }],
    skills: [{ name: "", skills: ["Excel", "SAP", "Negociação"] }],
    certifications: [], languages: [{ language: "Português", level: "C2" }], custom: [],
  };
}

describe.each(["en", "pt-BR"] as const)("PDF in %s", (lang) => {
  it("keeps all text, in order, on a long resume", async () => {
    const r = sample(lang, 5, 5);
    const pdf = await renderPdf(r);
    if (process.env.KEEP_PDF) await writeFile(`out/long-${lang}.pdf`, pdf);
    expect((await readPdf(pdf)).pages).toHaveLength(2);
    expect(await pdfProblems(pdf, r)).toEqual([]);
  });

  it("never separates a job's heading from its first bullet, or ends a page with a section title", async () => {
    // Different lengths move the page break through every possible position.
    for (let bullets = 1; bullets <= 9; bullets++) {
      const r = sample(lang, 4, bullets);
      r.summary = `${COPY[lang].bullet}. `.repeat((bullets % 4) + 1).trim();
      const pages = (await readPdf(await renderPdf(r))).pages.map(squash);
      r.experience.forEach((e) => {
        const page = pages.find((p) => p.includes(squash(`${e.title}${e.start}`)));
        expect(page).toContain(squash(e.bullets[0]!));
      });
      for (const page of pages) expect(page).not.toMatch(/(experience|experiência|skills|competências|education|formação|languages|idiomas)$/u);
    }
  });

  it("handles long words and empty sections", async () => {
    const r = sample(lang, 1, 1);
    r.basics.links = [`https://example.com/${"very-long-path-".repeat(12)}`];
    r.experience[0]!.bullets = [`Maintained ${"x".repeat(160)} daily`];
    Object.assign(r, { summary: "", skills: [], education: [], languages: [] });
    const pdf = await renderPdf(r);
    if (process.env.KEEP_PDF) await writeFile(`out/words-${lang}.pdf`, pdf);
    expect(await pdfProblems(pdf, r)).toEqual([]);
  });
});

it("sets the page size and metadata, with no product branding", async () => {
  const pdf = await renderPdf(sample("pt-BR", 1, 1));
  const raw = Buffer.from(pdf).toString("latin1");
  expect(raw).toMatch(/MediaBox \[0 0 595\.2\d* 841\.8\d*\]/);
  expect(raw).toContain("pt-BR");
  expect(raw.toLowerCase()).not.toContain("resumith");
});
