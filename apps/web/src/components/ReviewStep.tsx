"use client";
import { buildResume, isTranslated, keywordCoverage, omittedItems, sourceMap, withIds, type Claim } from "@resumith/core";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { addedWords } from "@/lib/diff.ts";
import { t } from "@/messages/en.ts";
import type { StepProps } from "./App.tsx";
import { evidenceOf } from "./state.ts";
import { ActionBar, AutoTextarea, StepHeading } from "./ui.tsx";

const r = t.review;

export function ReviewStep({ state, update, next, back }: StepProps) {
  const { claims, edited } = state;
  const { lang, analysis } = state.match!;
  const base = useMemo(() => withIds(state.facts!), [state.facts]);
  const sources = useMemo(() => sourceMap(base, evidenceOf(state)), [base, state.answers, state.match]);
  const [history, setHistory] = useState<{ claims: Claim[]; edited: string[] }[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const beforeEdit = useRef<string>("");
  const translated = isTranslated(base, lang);
  const omitted = omittedItems(base, claims);
  const coverage = keywordCoverage(analysis, state.resume, buildResume(base, claims, lang));
  const missing = coverage.filter((k) => !k.tailored).map((k) => k.term);
  const { interventions } = state.tailored!;

  function change(nextClaims: Claim[], path: string, isEdit = true) {
    setHistory((h) => [...h.slice(-49), { claims, edited }]);
    update({ claims: nextClaims, edited: isEdit ? [...new Set([...edited, path])] : edited.filter((p) => p !== path) });
  }
  const undo = () => {
    update(history.at(-1)!);
    setHistory((h) => h.slice(0, -1));
    setEditing(null);
  };
  const setText = (claim: Claim, text: string) => update({ claims: claims.map((c) => (c.path === claim.path ? { ...c, text } : c)) });
  const startEdit = (claim: Claim) => {
    beforeEdit.current = claim.text;
    setEditing(claim.path);
  };
  const finishEdit = (claim: Claim) => {
    setEditing(null);
    if (claim.text === beforeEdit.current) return;
    const old = claims.map((c) => (c.path === claim.path ? { ...c, text: beforeEdit.current } : c));
    setHistory((h) => [...h.slice(-49), { claims: old, edited }]);
    update({ claims: claim.text.trim() ? claims : claims.filter((c) => c !== claim), edited: [...new Set([...edited, claim.path])] });
  };
  const remove = (claim: Claim) => change(claims.filter((c) => c.path !== claim.path), claim.path);
  const restore = (item: (typeof omitted)[number]) => {
    const group = claims.find((c) => c.kind === "skill")?.path.split(".")[1] ?? "0";
    const path = item.kind === "skill" ? `skills.${group}.${item.id}` : `${item.owner}.${item.id}`;
    change([...claims, { path, kind: item.kind, owner: item.owner, text: item.text, sources: [item.id] }], path);
  };

  const row = (claim: Claim) => {
    const cited = claim.sources.flatMap((id) => sources.get(id) ?? []);
    // An entry's own heading is already on the screen.
    const shown = claim.sources.length > 1 && claim.owner ? cited.filter((s) => s.kind !== "entry") : cited;
    const isEdited = edited.includes(claim.path);
    // One sentence of a summary cannot be replaced by the whole original summary.
    const isPart = claim.kind === "summary" && claims.filter((c) => c.kind === "summary").length > 1;
    const original = !isPart && cited.length === 1 && cited[0]!.kind !== "evidence" && cited[0]!.kind !== "entry" ? cited[0]! : null;
    const same = shown.length === 1 && shown[0]!.text === claim.text;
    const isEditing = editing === claim.path;
    return (
      <li key={claim.path} data-path={claim.path} className="grid gap-x-8 gap-y-2 border-t border-line py-3 md:grid-cols-2">
        <div className="font-doc text-[0.9375rem] text-soft">
          {shown.map((s) => (
            <p key={s.text} className="mb-1 last:mb-0">
              {s.kind === "evidence" ? <span className="font-sans font-semibold">{r.yourAnswer}: </span> : null}{s.text}
            </p>
          ))}
        </div>
        <div>
          {isEditing ? (
            <AutoTextarea
              autoFocus
              aria-label={r.edit}
              className="font-doc"
              value={claim.text}
              onChange={(e) => setText(claim, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") { setText(claim, beforeEdit.current); setEditing(null); }
              }}
            />
          ) : (
            <p className="font-doc">
              {translated || isEdited ? claim.text : addedWords(shown.map((s) => s.text).join("\n"), claim.text).map((p, i) => {
                const word = p.text.trimEnd();
                return p.added ? <span key={i}><ins className="rounded-xs bg-mark decoration-pine decoration-1 underline-offset-3">{word}</ins>{p.text.slice(word.length)}</span> : p.text;
              })}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-x-4 text-sm">
            <button type="button" className="link" onClick={() => (isEditing ? finishEdit(claim) : startEdit(claim))}>{isEditing ? r.done : r.edit}</button>
            {original && !same && !isEditing ? (
              <button type="button" className="link" onClick={() => change(claims.map((c) => (c === claim ? { ...c, text: original.text } : c)), claim.path, false)}>{r.useOriginal}</button>
            ) : null}
            {isEditing ? null : <button type="button" className="link" onClick={() => remove(claim)}>{t.remove}</button>}
            {isEdited || same ? <span className="text-soft">{isEdited ? r.edited : r.unchanged}</span> : null}
          </div>
        </div>
      </li>
    );
  };

  const leftOut = (items: typeof omitted) =>
    items.map((item) => (
      <li key={item.id} className="grid gap-x-8 gap-y-1 border-t border-line py-3 md:grid-cols-2">
        <p className="font-doc text-[0.9375rem] text-soft">{item.text}</p>
        <p className="text-sm"><span className="text-soft">{r.leftOut}</span> <button type="button" className="link ml-3" onClick={() => restore(item)}>{r.restore}<span className="sr-only"> {item.text}</span></button></p>
      </li>
    ));

  const section = (key: string, title: string, list: Claim[], left: typeof omitted = [], sub?: string): ReactNode => (
    <section key={key} className="mt-6 first:mt-0">
      <h2>{title}</h2>
      {sub ? <p className="text-sm text-soft">{sub}</p> : null}
      <ul className="mt-2">{list.map(row)}{leftOut(left)}</ul>
      {list.length + left.length === 0 ? <p className="border-t border-line py-3 text-soft">{r.empty}</p> : null}
    </section>
  );
  const of = (kind: Claim["kind"]) => claims.filter((c) => c.kind === kind);
  const groups = [...new Set(of("skill").map((c) => c.path.split(".")[1]!))];

  return (
    <div className="flex flex-1 flex-col">
      <StepHeading>{r.title}</StepHeading>
      <p className="mt-1 max-w-[70ch] text-soft">{r.intro}{translated ? ` ${r.translated}` : ""}</p>
      <div className="mt-5 grid items-start gap-6 xl:grid-cols-[1fr_18rem]">
        <div className="sheet min-w-0 p-4 sm:p-6">
          <div aria-hidden className="mb-4 hidden grid-cols-2 gap-x-8 text-sm font-semibold text-soft md:grid"><span>{r.original}</span><span>{r.tailored}</span></div>
          {section("headline", r.headline, of("headline"))}
          {section("summary", r.summary, of("summary"))}
          {base.experience.map((e) => section(e.id, [e.title, e.employer].filter(Boolean).join(", "), claims.filter((c) => c.owner === e.id), omitted.filter((o) => o.owner === e.id), [e.start, e.end].filter(Boolean).join(" – ")))}
          {base.projects.map((p) => section(p.id, p.name, claims.filter((c) => c.owner === p.id), omitted.filter((o) => o.owner === p.id)))}
          <section className="mt-6">
            <h2>{r.skills}</h2>
            {groups.map((g) => {
              const name = claims.find((c) => c.kind === "group" && c.path.split(".")[1] === g);
              return (
                <div key={g} className="mt-2 border-t border-line pt-3">
                  {name ? <p className="font-doc font-semibold">{name.text}</p> : null}
                  <ul className="mt-1.5 flex flex-wrap gap-2">
                    {of("skill").filter((c) => c.path.split(".")[1] === g).map((c) => (
                      <li key={c.path} className="flex items-center gap-2 rounded-md border border-line py-0.5 pr-1 pl-2.5 font-doc">
                        {c.text}
                        <button type="button" className="link px-1 text-sm" onClick={() => remove(c)}>{t.remove}<span className="sr-only"> {c.text}</span></button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {omitted.some((o) => o.kind === "skill") ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <span className="text-sm text-soft">{r.leftOut}:</span>
                {omitted.filter((o) => o.kind === "skill").map((o) => (
                  <span key={o.id} className="flex items-center gap-2 px-1 font-doc text-soft">
                    {o.text}<button type="button" className="link font-sans text-sm" onClick={() => restore(o)}>{r.restore}<span className="sr-only"> {o.text}</span></button>
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        </div>
        <aside className="order-first grid gap-6 sm:grid-cols-2 xl:sticky xl:top-4 xl:order-none xl:grid-cols-1">
          <section>
            <h2>{r.checks}</h2>
            <p className="mt-1">{interventions.length ? r.checksSome(interventions.length) : r.checksNone}</p>
            {interventions.length ? (
              <ul className="mt-2 space-y-1">
                {interventions.map((i) => (
                  <li key={i.path}>
                    <details>
                      <summary className="text-sm"><span className="font-semibold">{r.actions[i.action]}:</span> {i.result ?? i.rejected}</summary>
                      <p className="mt-1 text-sm"><span className="font-semibold">{r.rejected}</span> {i.rejected}</p>
                      <p className="mb-2 text-sm text-soft">{i.problems[0]}</p>
                    </details>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-2 text-sm text-soft">{r.limits}</p>
          </section>
          <section>
            <h2>{r.coverage}</h2>
            <p className="mt-1">{r.coverageText(coverage.length - missing.length, coverage.filter((k) => k.base).length, coverage.length)}</p>
            {missing.length ? <p className="mt-1 text-sm text-soft">{r.coverageMissing} {missing.join(", ")}</p> : null}
          </section>
        </aside>
      </div>
      <div className="flex-1" />
      <ActionBar>
        <button type="button" className="btn btn-primary" disabled={editing !== null} onClick={() => next()}>{r.submit}</button>
        <button type="button" className="btn" onClick={back}>{t.back}</button>
        <button type="button" className="btn ml-auto" disabled={!history.length || editing !== null} onClick={undo}>{r.undo}</button>
      </ActionBar>
    </div>
  );
}
