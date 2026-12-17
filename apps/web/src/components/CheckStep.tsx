"use client";
import type { ExtractedResume } from "@resumith/core";
import { t } from "@/messages/en.ts";
import type { StepProps } from "./App.tsx";
import { ActionBar, Field, Notice, StepHeading } from "./ui.tsx";

const c = t.check;
type ListKey = keyof typeof c.sections;
type Entry = Record<string, string | string[]>;
/** Fields of each list section: [property, label, kind, width in a four-column grid]. */
type Spec = [string, string, "text" | "lines" | "commas", string][];
const HALF = "sm:col-span-2";
const FULL = "sm:col-span-4";
const SPECS: Record<ListKey, Spec> = {
  experience: [
    ["title", c.fields.title, "text", HALF], ["employer", c.fields.employer, "text", HALF],
    ["location", c.fields.location, "text", HALF], ["start", c.fields.start, "text", ""], ["end", c.fields.end, "text", ""],
    ["bullets", c.fields.bullets, "lines", FULL],
  ],
  projects: [
    ["name", c.fields.name, "text", HALF], ["link", c.fields.link, "text", HALF],
    ["start", c.fields.start, "text", ""], ["end", c.fields.end, "text", ""], ["bullets", c.fields.bullets, "lines", FULL],
  ],
  education: [
    ["degree", c.fields.degree, "text", HALF], ["field", c.fields.field, "text", HALF],
    ["institution", c.fields.institution, "text", HALF], ["start", c.fields.start, "text", ""], ["end", c.fields.end, "text", ""],
    ["details", c.fields.details, "lines", FULL],
  ],
  skills: [["name", c.fields.group, "text", ""], ["skills", c.fields.skills, "commas", "sm:col-span-3"]],
  certifications: [["name", c.fields.name, "text", HALF], ["issuer", c.fields.issuer, "text", ""], ["date", c.fields.date, "text", ""]],
  languages: [["language", c.fields.language, "text", HALF], ["level", c.fields.level, "text", HALF]],
  custom: [["title", c.fields.section, "text", FULL], ["bullets", c.fields.items, "lines", FULL]],
};
const SEPARATOR = { text: "", lines: "\n", commas: ", " };

/** Text that is being typed may have empty items. They are removed when the user confirms. */
function clean(r: ExtractedResume): ExtractedResume {
  const walk = (v: unknown): unknown =>
    typeof v === "string" ? v.trim()
    : Array.isArray(v) ? v.map(walk).filter((x) => (typeof x === "string" ? x : Object.values(x as Entry).some((y) => y.length)))
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    : v;
  return walk(r) as ExtractedResume;
}

export function CheckStep({ state, update, next, back, progress, error }: StepProps) {
  const facts = state.facts!;
  const { invented, missed } = state.parsed!;
  const set = (patch: Partial<ExtractedResume>) => update({ facts: { ...facts, ...patch } });
  const warning = (value: string | string[]) =>
    [value].flat().some((v) => v && invented.includes(v)) ? c.invented : undefined;

  const basic = (key: "name" | "headline" | "email" | "phone" | "location") => (
    <Field label={c.fields[key]} value={facts.basics[key]} warning={warning(facts.basics[key])} onChange={(v) => set({ basics: { ...facts.basics, [key]: v } })} />
  );

  const list = (key: ListKey) => {
    const entries = facts[key] as Entry[];
    const spec = SPECS[key];
    const replace = (list: Entry[]) => set({ [key]: list });
    return (
      <section key={key} className="border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>{c.sections[key]}</h2>
          <button
            type="button"
            className="btn"
            onClick={() => replace([...entries, Object.fromEntries(spec.map(([prop, , kind]) => [prop, kind === "text" ? "" : []]))])}
          >
            {c.addTo(c.sections[key])}
          </button>
        </div>
        {entries.map((entry, i) => (
          <div key={i} role="group" aria-label={`${c.sections[key]} ${i + 1}`} className="mt-4 grid gap-x-4 gap-y-3 not-first-of-type:border-t not-first-of-type:border-line not-first-of-type:pt-4 sm:grid-cols-4">
            {spec.map(([prop, label, kind, width]) => {
              const value = entry[prop]!;
              return (
                <div key={prop} className={width}>
                  <Field
                    label={label}
                    multiline={kind !== "text"}
                    warning={warning(value)}
                    value={Array.isArray(value) ? value.join(SEPARATOR[kind]) : value}
                    onChange={(v) => replace(entries.map((e, j) => (j === i ? { ...e, [prop]: kind === "text" ? v : v.split(kind === "lines" ? "\n" : /, ?/) } : e)))}
                  />
                </div>
              );
            })}
            <div className={FULL}>
              <button type="button" className="link" onClick={() => replace(entries.filter((_, j) => j !== i))}>
                {c.removeItem(String(entry[spec[0]![0]]))}
              </button>
            </div>
          </div>
        ))}
      </section>
    );
  };

  return (
    <div className="flex flex-1 flex-col">
      <StepHeading>{c.title}</StepHeading>
      <p className="mt-1 max-w-[70ch] text-soft">{c.intro}</p>
      <div className="mt-5 space-y-3 empty:hidden">
        {invented.length ? <Notice kind="warn">{c.inventedSummary(invented.length)}</Notice> : null}
        {missed.length ? (
          <Notice kind="warn">
            {c.missed}
            <ul className="mt-1 list-disc pl-5">{missed.map((line) => <li key={line}>{line}</li>)}</ul>
          </Notice>
        ) : null}
      </div>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <fieldset disabled={progress !== null} className="sheet min-w-0 space-y-6 p-4 sm:p-6">
          <section>
            <h2>{c.basics}</h2>
            <div className="mt-4 grid gap-x-4 gap-y-3 sm:grid-cols-2">
              {basic("name")}{basic("headline")}{basic("email")}{basic("phone")}{basic("location")}
              <Field label={c.fields.links} multiline value={facts.basics.links.join("\n")} warning={warning(facts.basics.links)} onChange={(v) => set({ basics: { ...facts.basics, links: v.split("\n") } })} />
              <div className="sm:col-span-2">
                <Field label={c.summary} multiline value={facts.summary} warning={warning(facts.summary)} onChange={(summary) => set({ summary })} />
              </div>
            </div>
          </section>
          {(Object.keys(SPECS) as ListKey[]).map(list)}
        </fieldset>
        <section className="order-first lg:sticky lg:top-4 lg:order-none">
          <h2 id="source-title">{c.source}</h2>
          <div tabIndex={0} role="region" aria-labelledby="source-title" className="mt-2 max-h-48 overflow-auto font-doc text-[0.9375rem] whitespace-pre-wrap lg:max-h-[calc(100dvh-12rem)]">
            {state.resume}
          </div>
        </section>
      </div>
      <div className="flex-1" />
      <ActionBar error={error}>
        {progress ?? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => next({ facts: clean(facts) })}>{c.submit}</button>
            <button type="button" className="btn" onClick={back}>{t.back}</button>
          </>
        )}
      </ActionBar>
    </div>
  );
}
