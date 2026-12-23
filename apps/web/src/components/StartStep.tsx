"use client";
import { useRef, useState } from "react";
import { AppError, readFile } from "@/lib/client.ts";
import { MAX_TEXT, MIN_TEXT } from "@/lib/limits.ts";
import { t } from "@/messages/en.ts";
import type { StepProps } from "./App.tsx";
import { isCurrent } from "./state.ts";
import { ActionBar, StepHeading } from "./ui.tsx";

const problemWith = (field: string, text: string, min: number) =>
  text.trim().length < min ? t.start.short(field, min) : text.length > MAX_TEXT ? t.start.long(field, text.length - MAX_TEXT) : "";

export function StartStep({ state, update, next, quick, progress, error }: StepProps) {
  const [checked, setChecked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const resumeProblem = problemWith(t.start.resume, state.resume, MIN_TEXT);
  const jobProblem = problemWith(t.start.job, state.job, MIN_TEXT);
  const contextProblem = problemWith(t.start.context, state.context, 0);

  async function upload(f: File | undefined) {
    if (!f) return;
    setFileError("");
    setUploading(true);
    try {
      update({ resume: await readFile(f) });
    } catch (e) {
      setFileError(e instanceof AppError ? e.message : t.errors.unknown);
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  }

  const area = (key: "resume" | "job" | "context", problem: string, placeholder: string, height: string) => (
    <>
      <textarea
        id={key}
        value={state[key]}
        onChange={(e) => update({ [key]: e.target.value })}
        placeholder={placeholder}
        aria-invalid={checked && problem ? true : undefined}
        aria-describedby={`${key}-error`}
        className={`field ${height}`}
      />
      <p id={`${key}-error`} role="alert" className="text-bad">{(checked && problem) || (key === "resume" && fileError)}</p>
    </>
  );

  return (
    <form
      noValidate
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        setChecked(true);
        const first = resumeProblem ? "resume" : jobProblem ? "job" : contextProblem ? "context" : null;
        if (first) document.getElementById(first)?.focus();
        else if ((e.nativeEvent as SubmitEvent).submitter?.id === "stepwise") next();
        else quick();
      }}
    >
      <StepHeading>{t.start.title}</StepHeading>
      <fieldset disabled={progress !== null} className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4">
            <label htmlFor="resume" className="text-lg font-semibold">{t.start.resume}</label>
            <div className="flex items-center gap-3">
              <span className="text-sm text-soft" id="upload-hint">{t.start.uploadHint}</span>
              <button type="button" className="link" disabled={uploading} aria-describedby="upload-hint" onClick={() => file.current?.click()}>
                {uploading ? t.start.uploading : t.start.upload}
              </button>
              <input ref={file} type="file" hidden data-testid="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => void upload(e.target.files?.[0])} />
            </div>
          </div>
          {area("resume", resumeProblem, t.start.resumePlaceholder, "h-[max(14rem,calc(100dvh-28rem))]")}
        </div>
        <div className="space-y-2">
          <div className="flex min-h-8 items-center"><label htmlFor="job" className="text-lg font-semibold">{t.start.job}</label></div>
          {area("job", jobProblem, t.start.jobPlaceholder, "h-[max(14rem,calc(100dvh-28rem))]")}
        </div>
        <div className="space-y-2">
          <label htmlFor="context" className="block font-semibold">{t.start.context}</label>
          {area("context", contextProblem, t.start.contextPlaceholder, "h-24")}
        </div>
        <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <div className="space-y-2">
            <label htmlFor="lang" className="block font-semibold">{t.start.language}</label>
            <select id="lang" className="field w-auto" value={state.lang} onChange={(e) => update({ lang: e.target.value as typeof state.lang })}>
              {Object.entries(t.start.languages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="pages" className="block font-semibold">{t.start.length}</label>
            <select id="pages" className="field w-auto" value={state.pages} onChange={(e) => update({ pages: e.target.value === "2" ? 2 : 1 })}>
              <option value={1}>{t.start.pages[1]}</option>
              <option value={2}>{t.start.pages[2]}</option>
            </select>
          </div>
        </div>
      </fieldset>
      <div className="flex-1" />
      <ActionBar error={error}>
        {progress ?? (
          <>
            <button type="submit" className="btn btn-primary" disabled={uploading}>{isCurrent.tailored(state) ? t.start.open : t.start.submit}</button>
            <button type="submit" id="stepwise" className="btn" disabled={uploading} aria-describedby="stepwise-hint">{t.start.stepwise}</button>
            <p className="max-w-[75ch] flex-1 basis-72 text-sm text-soft"><span id="stepwise-hint">{t.start.stepwiseHint}</span> {t.start.privacy}</p>
          </>
        )}
      </ActionBar>
    </form>
  );
}
