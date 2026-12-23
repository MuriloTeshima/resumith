import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readPdf } from "@resumith/documents";
import { readFile } from "node:fs/promises";

const accessible = async (page: Page) =>
  expect((await new AxeBuilder({ page }).exclude("iframe").analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
const shot = (page: Page, name: string) =>
  process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : undefined;
const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const heading = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeFocused();

async function openReview(page: Page) {
  await page.goto("/");
  await click(page, "Go step by step");
  await click(page, "These facts are correct");
  await heading(page, /How you compare/);
  await click(page, "Write my resume");
  await heading(page, "Review every change");
}

test("goes from a resume and a posting to a PDF", async ({ page }) => {
  await page.goto("/");
  await heading(page, "Start with your resume and the job");
  await accessible(page);
  await shot(page, "1-start");
  await click(page, "Go step by step");

  await heading(page, "Check what was read from your resume");
  await expect(page.getByLabel("Employer").first()).toHaveValue("Northfold Payments");
  await accessible(page);
  await shot(page, "2-check");
  await page.getByLabel("Phone").fill("+1 555 0199");
  await click(page, "These facts are correct");

  await heading(page, /How you compare: Senior Backend Engineer, Larkspur Health/);
  await page.getByLabel(/The job asks for Kubernetes/).fill("No");
  await accessible(page);
  await shot(page, "3-questions");
  await click(page, "Write my resume");

  await heading(page, "Review every change");
  await expect(page.getByText("5 statements failed and were corrected.")).toBeVisible();
  await accessible(page);
  await shot(page, "4-review");
  const item = page.locator('[data-path="exp1.0"]');
  await item.getByRole("button", { name: "Edit" }).click();
  await item.getByRole("textbox").fill("Cut report time from 40 minutes to 6 minutes");
  await item.getByRole("button", { name: "Done" }).click();
  await expect(item.getByText("Edited by you")).toBeVisible();
  await page.getByRole("button", { name: /Put back Answered support tickets/ }).click();
  await click(page, "Create the PDF");

  await heading(page, "Your resume is ready");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download PDF" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Dana-Whitlock_Senior-Backend-Engineer_Larkspur-Health.pdf");
  const { text, pages } = await readPdf(new Uint8Array(await readFile(await file.path())));
  expect(pages).toHaveLength(1);
  for (const part of ["+1 555 0199", "Cut report time from 40 minutes", "Answered support tickets"]) expect(text).toContain(part);
  expect(text).not.toContain("Kubernetes");
  await accessible(page);
  await shot(page, "5-pdf");
});

test("creates the resume in one action", async ({ page }) => {
  await page.goto("/");
  await click(page, "Create my resume");
  await heading(page, "Your resume is ready");
  await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
  await accessible(page);
  await click(page, "Back");
  await heading(page, "Review every change");
  await expect(page.getByText("5 statements failed and were corrected.")).toBeVisible();
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: "Resume and job" }).click();
  await expect(page.getByRole("button", { name: "Open my resume" })).toBeVisible();
});

test("undoes edits, removals, and reverts", async ({ page }) => {
  await openReview(page);
  const item = page.locator('[data-path="exp1.0"]');
  const original = "Reduced average settlement report time from 40 minutes to 6 minutes by rewriting PostgreSQL queries";
  await item.getByRole("button", { name: "Use original" }).click();
  await expect(item.getByText(original)).toHaveCount(2);
  await click(page, "Undo");
  await expect(item.getByText(original)).toHaveCount(1);
  await item.getByRole("button", { name: "Remove" }).click();
  await expect(item).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Put back Reduced average/ })).toBeVisible();
  await click(page, "Undo");
  await expect(item).toHaveCount(1);
  await item.getByRole("button", { name: "Edit" }).click();
  await item.getByRole("textbox").fill("Something else");
  await item.getByRole("textbox").press("Escape");
  await expect(item.getByText("Something else")).toHaveCount(0);
});

test("keeps the work after a reload", async ({ page }) => {
  await openReview(page);
  await page.locator('[data-path="exp1.1"]').getByRole("button", { name: "Remove" }).click();
  await page.reload();
  await heading(page, "Review every change");
  await expect(page.locator('[data-path="exp1.1"]')).toHaveCount(0);
});

test("explains problems and keeps the text", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Job posting").fill("Too short");
  await click(page, "Go step by step");
  await expect(page.getByText(/Job posting: this looks too short/)).toBeVisible();
  await expect(page.getByLabel("Job posting")).toBeFocused();

  await page.getByTestId("file").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from([0, 1, 2]) });
  await expect(page.getByText(/file type is not supported/)).toBeVisible();
  await page.getByTestId("file").setInputFiles({ name: "cv.md", mimeType: "text/markdown", buffer: Buffer.from("# My resume from a file") });
  await expect(page.getByLabel("Your resume")).toHaveValue("# My resume from a file");
});

test("shows a server error, and lets the user cancel and retry", async ({ page }) => {
  await page.goto("/");
  await page.route("**/api/parse", (r) => r.fulfill({ contentType: "application/x-ndjson", body: '{"type":"step","step":"extract"}\n{"type":"error","message":"Out of credit."}\n' }));
  await click(page, "Go step by step");
  await expect(page.getByRole("alert").filter({ hasText: "Out of credit." })).toBeVisible();
  await page.unroute("**/api/parse");
  await page.route("**/api/parse", () => {});
  await click(page, "Go step by step");
  await expect(page.getByRole("status")).toHaveText("Reading your resume…");
  await click(page, "Cancel");
  await page.unroute("**/api/parse");
  await click(page, "Go step by step");
  await heading(page, "Check what was read from your resume");
});

test("rejects requests from other sites", async ({ request }) => {
  const data = { resume: "x" };
  const cases: Record<string, string>[] = [{ origin: "https://example.com" }, { origin: "http://evil.test", host: "evil.test" }, {}];
  for (const headers of cases) {
    expect((await request.post("/api/parse", { data, headers })).status()).toBe(403);
  }
});

test("has no sideways scrolling on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.goto("/");
  await fits();
  await shot(page, "m1-start");
  await click(page, "Go step by step");
  await heading(page, "Check what was read from your resume");
  await fits();
  await shot(page, "m2-check");
  await click(page, "These facts are correct");
  await heading(page, /How you compare/);
  await fits();
  await click(page, "Write my resume");
  await heading(page, "Review every change");
  await fits();
  await shot(page, "m4-review");
});
