"use client";
import type { PipelineStep } from "@resumith/core";
import { useEffect, useId, useRef, type ReactNode, type TextareaHTMLAttributes } from "react";
import { t } from "@/messages/en.ts";

/** The heading takes focus when a step opens, so keyboard and screen reader users start there. */
export function StepHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

export function Notice({ kind, children }: { kind: "bad" | "warn"; children: ReactNode }) {
  return (
    <div role={kind === "bad" ? "alert" : undefined} className={`rounded-lg px-4 py-3 ${kind === "bad" ? "bg-bad-bg text-bad" : "bg-warn-bg text-warn"}`}>
      {children}
    </div>
  );
}

/** Grows with its content, so that nothing is hidden behind a scrollbar. */
export function AutoTextarea({ value, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  return <textarea {...props} value={value} rows={1} className={`field [field-sizing:content] ${props.className ?? ""}`} />;
}

export function Field({ label, value, onChange, multiline, warning }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean; warning?: string;
}) {
  const id = useId();
  const props = {
    id,
    value,
    "aria-describedby": warning ? `${id}-w` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {multiline ? <AutoTextarea {...props} /> : <input {...props} className="field" />}
      {warning ? <p id={`${id}-w`} className="mt-1 rounded bg-warn-bg px-2 py-1 text-sm text-warn">{warning}</p> : null}
    </div>
  );
}

export function Progress({ steps, onCancel }: { steps: PipelineStep[]; onCancel: () => void }) {
  return (
    <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
      <p role="status" className="flex items-center gap-3 font-semibold">
        <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-line border-t-pine" />
        {t.working[steps.at(-1) ?? "extract"]}…
      </p>
      <button type="button" className="btn" onClick={onCancel}>{t.cancel}</button>
    </div>
  );
}

/** The main action stays visible at the bottom of the window. */
export function ActionBar({ children, error }: { children: ReactNode; error?: string }) {
  return (
    <div className="sticky bottom-0 z-10 mx-[calc(50%-50vw)] mt-8 border-t border-line bg-sheet py-3">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
      {error ? <div className="mb-3"><Notice kind="bad">{error}</Notice></div> : null}
      <div className="flex min-h-10 flex-wrap items-center gap-3">{children}</div>
      </div>
    </div>
  );
}
