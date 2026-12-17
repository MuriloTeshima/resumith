"use client";
import { t } from "@/messages/en.ts";
import type { StepProps } from "./App.tsx";
import { isCurrent } from "./state.ts";
import { ActionBar, AutoTextarea, Notice, StepHeading } from "./ui.tsx";

const q = t.questions;
const STATUS = { supported: "bg-mark text-pine-dark", partial: "bg-warn-bg text-warn", missing: "bg-canvas text-ink" };

export function QuestionsStep({ state, update, next, back, progress, error }: StepProps) {
  const { analysis, requirements } = state.match!;
  const asked = requirements.filter((r) => r.question);
  const current = isCurrent.tailored(state);
  return (
    <div className="flex flex-1 flex-col">
      <StepHeading>{q.title([analysis.title, analysis.company].filter(Boolean).join(", "))}</StepHeading>
      <div className="mt-5 grid items-start gap-8 lg:grid-cols-2">
        <section>
          <h2>{q.questions}</h2>
          {asked.length ? (
            <fieldset disabled={progress !== null}>
              <p className="mt-1 text-soft">{q.intro}</p>
              {asked.map((r, i) => (
                <div key={r.question} className="mt-5">
                  <label htmlFor={`q${i}`} className="mb-1.5 block font-semibold">{r.question}</label>
                  <AutoTextarea
                    id={`q${i}`}
                    className="min-h-16"
                    maxLength={2000}
                    placeholder={q.answerPlaceholder}
                    value={state.answers[r.question] ?? ""}
                    onChange={(e) => update({ answers: { ...state.answers, [r.question]: e.target.value } })}
                  />
                </div>
              ))}
            </fieldset>
          ) : <p className="mt-1 text-soft">{q.noQuestions}</p>}
        </section>
        <section>
          <h2>{q.requirements}</h2>
          {requirements.length ? (
            <ul className="sheet mt-3 divide-y divide-line">
              {requirements.map((r) => (
                <li key={r.text} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                  <span className="flex-1 basis-56">{r.text}{r.importance === "preferred" ? <span className="text-soft"> ({q.preferred.toLowerCase()})</span> : null}</span>
                  <span className={`rounded px-2 py-0.5 text-sm font-semibold ${STATUS[r.status]}`}>{q.status[r.status]}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-1 text-soft">{q.none}</p>}
        </section>
      </div>
      {state.edited.length && !current ? <div className="mt-6"><Notice kind="warn">{q.replaces}</Notice></div> : null}
      <div className="flex-1" />
      <ActionBar error={error}>
        {progress ?? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => next()}>{current ? q.next : q.submit}</button>
            <button type="button" className="btn" onClick={back}>{t.back}</button>
          </>
        )}
      </ActionBar>
    </div>
  );
}
