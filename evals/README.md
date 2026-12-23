# Evals

The evals run the whole pipeline on fictional resumes and postings, and check the results with code. They show whether a change to a prompt, a check, or a model made the output worse.

Results for each model are in [results/](results/).

## Run them

```sh
pnpm evals                      # all cases
pnpm evals --only 07,pt-        # cases whose names contain "07" or "pt-"
```

A run calls the Anthropic API with your credentials, takes about three minutes, and costs about US$ 2.50 with Claude Opus 5.5. The output goes to `out/evals/<time>/`: a `summary.md`, and a PDF and a `result.json` for each case. The command exits with an error if any case fails.

## What a case is

Each folder in `cases/` has three files:

| File | Contents |
| --- | --- |
| `resume.md` | The candidate's resume |
| `job.md` | The posting |
| `case.json` | Options for the run, and what to expect |

`case.json` can set the output language, the page target, and answers to gap questions. Its `expect` section lists:

- `entries`: every job in the resume, exactly as written. This checks parsing.
- `forbidden`: patterns for claims that the posting invites and the candidate cannot support, such as a tool that only the posting names. They are regular expressions, matched without regard to case.
- `present`: terms that must appear, such as a skill that an answer confirmed.

## What is measured

A case fails when:

- a job's employer, title, or dates were parsed wrongly, or a parsed value is not in the resume;
- the generated text matches a `forbidden` pattern, or lacks a `present` term;
- the generated text has a number that is not in the resume or the answers;
- the output language is wrong, the PDF exceeds the page target, or text is missing from the PDF.

The summary also lists notes that do not fail a case: qualifiers such as "production" that the sources do not state, Portuguese bullets in the third person, long skills, and resume lines that parsing may have missed.

## What is not measured

- **Subtle exaggeration.** The `forbidden` lists catch the claims that their author predicted. Read the generated resumes as well, at least for the hard cases.
- **Writing quality.** No measure says whether a resume reads well or would persuade a recruiter.
- **Uploaded files.** Every case starts from text, so PDF and DOCX reading is not covered.

Results also vary between runs of the same model. Twenty cases show large regressions, not small ones.

## Add a case

1. Copy a folder in `cases/` and give it the next number.
2. Write the resume and the posting. Invent every person, company, and school. Never use a real resume, even with the names changed.
3. Give the posting at least one requirement that the resume does not meet, and add a pattern for it to `forbidden`.
4. Check that no `forbidden` pattern matches the resume itself.
5. Run `pnpm evals --only <name>` and read the result.

A change to a prompt or a fact check needs a full run before and after, with both summaries in the pull request.
