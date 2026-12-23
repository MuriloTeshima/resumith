"use client";
import type { JobMatch, ParsedResume, PipelineStep, StepRecord, Tailored } from "@resumith/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppError, runSteps } from "@/lib/client.ts";
import { t } from "@/messages/en.ts";
import { CheckStep } from "./CheckStep.tsx";
import { PdfStep } from "./PdfStep.tsx";
import { QuestionsStep } from "./QuestionsStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";
import { StartStep } from "./StartStep.tsx";
import { canOpen, emptyState, isCurrent, load, matchInput, save, STEPS, tailorInput, type State, type Step } from "./state.ts";
import { Notice, Progress } from "./ui.tsx";

export type StepProps = {
  state: State;
  update: (patch: Partial<State>) => void;
  /** Applies a last change, runs what the next step needs, and opens it. */
  next: (patch?: Partial<State>) => void;
  /** Runs every remaining step without stopping, and opens the PDF. */
  quick: () => void;
  back: () => void;
  /** Replaces the actions while a request is running. */
  progress: React.ReactNode;
  error: string;
};

export function App({ problem, example }: { problem: string | null; example?: { resume: string; job: string } }) {
  const [state, setState] = useState<State | null>(null);
  const [running, setRunning] = useState<PipelineStep[] | null>(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const abort = useRef<AbortController | null>(null);

  // Saved work exists only in the browser, so it is read after the first render.
  useEffect(() => setState(load() ?? emptyState(example)), []);
  useEffect(() => {
    if (state) save(state);
  }, [state]);
  useEffect(() => () => abort.current?.abort(), []);

  const update = useCallback((patch: Partial<State>) => setState((s) => ({ ...s!, ...patch })), []);

  async function run<T>(path: string, body: unknown, apply: (result: T, usage: StepRecord[]) => Partial<State>) {
    const controller = new AbortController();
    abort.current = controller;
    setError("");
    setRunning([]);
    try {
      const { result, usage } = await runSteps<T>(path, body, (step) => setRunning((r) => [...(r ?? []), step]), controller.signal);
      update(apply(result, usage));
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof AppError ? e.message : t.errors.unknown);
    } finally {
      setRunning(null);
    }
  }

  async function quick(from: State) {
    const controller = new AbortController();
    abort.current = controller;
    setError("");
    setRunning([]);
    let s = from;
    const call = async <T,>(path: string, body: unknown, apply: (result: T, usage: StepRecord[]) => Partial<State>) => {
      const { result, usage } = await runSteps<T>(path, body, (step) => setRunning((r) => [...(r ?? []), step]), controller.signal);
      const patch = apply(result, usage);
      s = { ...s, ...patch };
      // Each result is kept as it arrives, so a later failure does not lose it.
      update(patch);
    };
    try {
      if (!isCurrent.parsed(s)) {
        const { resume } = s;
        await call<ParsedResume>("/api/parse", { resume }, (parsed, usage) => ({ parsed: { ...parsed, from: resume }, facts: parsed.extracted, usage }));
      }
      if (!isCurrent.match(s)) {
        const input = matchInput(s);
        await call<JobMatch>("/api/match", input, (match, usage) => ({ match: { ...match, from: JSON.stringify(input) }, usage: [...s.usage, ...usage] }));
      }
      if (!isCurrent.tailored(s)) {
        const input = tailorInput(s);
        await call<Tailored>("/api/tailor", input, (tailored, usage) => ({
          tailored: { ...tailored, from: JSON.stringify(input) }, claims: tailored.claims, edited: [], usage: [...s.usage, ...usage],
        }));
      }
      update({ step: "pdf" });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof AppError ? e.message : t.errors.unknown);
    } finally {
      setRunning(null);
    }
  }

  const open = (step: Step) => {
    setError("");
    update({ step });
  };

  if (!state) return null;

  const next = (patch: Partial<State> = {}) => {
    const s = { ...state, ...patch };
    update(patch);
    if (s.step === "start") {
      if (isCurrent.parsed(s)) return open("check");
      const { resume } = s;
      return void run<ParsedResume>("/api/parse", { resume }, (parsed, usage) => ({
        parsed: { ...parsed, from: resume }, facts: parsed.extracted, usage, step: "check",
      }));
    }
    if (s.step === "check") {
      if (isCurrent.match(s)) return open("questions");
      const input = matchInput(s);
      return void run<JobMatch>("/api/match", input, (match, usage) => ({
        match: { ...match, from: JSON.stringify(input) }, usage: [...s.usage, ...usage], step: "questions",
      }));
    }
    if (s.step === "questions") {
      if (isCurrent.tailored(s)) return open("review");
      const input = tailorInput(s);
      return void run<Tailored>("/api/tailor", input, (tailored, usage) => ({
        tailored: { ...tailored, from: JSON.stringify(input) }, claims: tailored.claims, edited: [], usage: [...s.usage, ...usage], step: "review",
      }));
    }
    open("pdf");
  };

  const s = state;
  const props: StepProps = {
    state: s,
    update,
    error,
    next,
    quick: () => void quick(s),
    back: () => open(STEPS[STEPS.indexOf(s.step) - 1]!),
    progress: running ? <Progress steps={running.length ? running : [s.step === "check" ? "analyze" : s.step === "questions" ? "tailor" : "extract"]} onCancel={() => abort.current?.abort()} /> : null,
  };
  const Current = { start: StartStep, check: CheckStep, questions: QuestionsStep, review: ReviewStep, pdf: PdfStep }[s.step];

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-2 py-4">
        <p className="text-lg font-bold">{t.app.name}</p>
        <nav aria-label={t.stepsLabel} className="order-last w-full sm:order-none sm:w-auto">
          <ol className="flex flex-wrap gap-x-5 gap-y-1">
            {STEPS.map((step) => (
              <li key={step}>
                <button
                  type="button"
                  disabled={running !== null || !canOpen(s, step)}
                  aria-current={step === s.step ? "step" : undefined}
                  onClick={() => open(step)}
                  className={`min-h-8 border-b-2 ${step === s.step ? "border-pine font-semibold" : "border-transparent text-soft enabled:hover:text-ink enabled:hover:underline"}`}
                >
                  {t.steps[step]}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {confirming ? (
            <>
              <span>{t.startOverConfirm}</span>
              <button type="button" className="link" onClick={() => { setState(emptyState(example)); setError(""); setConfirming(false); }}>{t.startOverYes}</button>
              <button type="button" className="link" onClick={() => setConfirming(false)}>{t.cancel}</button>
            </>
          ) : (
            <button type="button" className="link" disabled={running !== null} onClick={() => setConfirming(true)}>{t.startOver}</button>
          )}
        </div>
      </header>
      <main className="flex flex-1 flex-col">
        <div className="space-y-3 pb-4 empty:hidden">
          {problem ? <Notice kind="bad"><strong>{t.setup}</strong> {problem}</Notice> : null}
          {example && s.step === "start" ? <Notice kind="warn">{t.example}</Notice> : null}
        </div>
        <Current key={s.step} {...props} />
      </main>
    </div>
  );
}
