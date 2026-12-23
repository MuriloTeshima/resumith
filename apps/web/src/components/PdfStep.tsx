"use client";
import { useEffect, useState } from "react";
import { AppError, post } from "@/lib/client.ts";
import type { PdfResult } from "@/lib/types.ts";
import { t } from "@/messages/en.ts";
import type { StepProps } from "./App.tsx";
import { ActionBar, Notice, StepHeading } from "./ui.tsx";

const p = t.pdf;

/** "name-company-title.pdf", with characters that are safe on every system. */
function fileName(parts: string[]): string {
  const safe = parts.map((s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
  return `${safe.filter(Boolean).join("-").slice(0, 100) || "resume"}.pdf`;
}

export function PdfStep({ state, back }: StepProps) {
  const { analysis, lang } = state.match!;
  const [size, setSize] = useState<"A4" | "LETTER">(lang === "en" ? "LETTER" : "A4");
  const [attempt, setAttempt] = useState(0);
  const [pdf, setPdf] = useState<(PdfResult & { url: string }) | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    setPdf(null);
    setError("");
    post<PdfResult>("/api/pdf", { resume: state.facts, claims: state.claims, lang, size }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        const bytes = Uint8Array.from(atob(result.pdf), (ch) => ch.charCodeAt(0));
        url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        setPdf({ ...result, url });
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof AppError ? e.message : t.errors.unknown);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [size, attempt]);

  const total = (key: "input" | "output") => state.usage.reduce((n, u) => n + u[key], 0);
  return (
    <div className="flex flex-1 flex-col">
      <StepHeading>{p.title}</StepHeading>
      <p className="mt-1 max-w-[75ch] text-soft">{p.intro}</p>
      <div className="mt-4 space-y-3 empty:hidden">
        {pdf && pdf.pages > state.pages ? <Notice kind="warn">{p.tooLong(pdf.pages, state.pages)}</Notice> : null}
        {pdf?.problems.length ? <Notice kind="warn">{p.problems} {pdf.problems.join("; ")}</Notice> : null}
        {error ? <Notice kind="bad">{error} <button type="button" className="link ml-2" onClick={() => setAttempt((n) => n + 1)}>{p.retry}</button></Notice> : null}
      </div>
      <div className="mt-4 flex flex-1 flex-col">
        {pdf && !navigator.pdfViewerEnabled ? (
          // Without a viewer, the frame would start a download by itself.
          <p className="sheet grid min-h-[40dvh] flex-1 place-items-center p-4 text-center text-soft">{p.noPreview}</p>
        ) : pdf ? (
          <iframe key={pdf.url} src={pdf.url} title={p.preview} className="min-h-[70dvh] w-full flex-1 rounded-lg border border-line bg-sheet" />
        ) : error ? null : (
          <p role="status" className="sheet grid min-h-[70dvh] flex-1 place-items-center text-soft">{p.creating}</p>
        )}
      </div>
      <ActionBar>
        {pdf ? (
          <>
            <a className="btn btn-primary" href={pdf.url} download={fileName([state.facts!.basics.name, analysis.company, analysis.title])}>{p.download}</a>
            <a className="btn" href={pdf.url} target="_blank" rel="noreferrer">{p.open}</a>
          </>
        ) : null}
        <button type="button" className="btn" onClick={back}>{t.back}</button>
        <label htmlFor="size" className="ml-auto font-semibold">{p.size}</label>
        <select id="size" className="field w-auto" value={size} onChange={(e) => setSize(e.target.value as typeof size)}>
          <option value="LETTER">{p.sizes.LETTER}</option>
          <option value="A4">{p.sizes.A4}</option>
        </select>
        <p className="w-full text-sm text-soft">{pdf ? `${p.pages(pdf.pages)}. ` : ""}{total("input") ? p.usage(total("input"), total("output")) : ""}</p>
      </ActionBar>
    </div>
  );
}
