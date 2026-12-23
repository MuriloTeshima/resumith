# PRD 00: Overview

## Problem

Job seekers are told to adapt their resume to each posting. Doing it by hand is slow, so most people send the same file everywhere. Pasting everything into a chat assistant is faster, but it has three problems:

- It can invent skills, numbers, or responsibilities, and the candidate has to catch them.
- It returns text, so the candidate still has to lay out and export a document.
- Nothing is kept: each application starts again from zero.

## Product

The user saves a base resume once. For each job, they paste the posting and any related material. Resumith identifies what the job asks for, compares it with the candidate's real experience, rewrites the resume, shows every change for review, and exports a PDF.

## Users

- **Primary: the self-hosting job seeker.** Comfortable running a Docker command and obtaining an API key. Applies to several jobs and wants each resume tailored in minutes.
- **Secondary: the contributor.** Wants to add a template, a provider, or a language without understanding the whole codebase.

People who cannot self-host are not served by v0.1. A hosted version could serve them later, and the architecture keeps that option open.

## Principles

1. **Never invent facts.** Every claim must trace back to something the user provided. This takes priority over matching the posting.
2. **The user has the last word.** Nothing is exported without the user seeing what changed.
3. **Data stays with the user.** Resume content leaves the instance only in requests to the LLM provider the user configured. There is no telemetry.
4. **Simple to run.** One container and one API key are enough.

## Scope for v0.1

**Included**

- One or more base resumes, pasted or uploaded as PDF or DOCX
- Job posting and extra context as pasted text
- Job analysis, gap questions, tailoring, and fact checks
- Review and manual editing
- PDF export with two templates
- Resumes in English and Brazilian Portuguese, including translation between them
- Anthropic, OpenAI, Gemini, and Ollama
- A history of applications and generated versions

**Not included**

- Accounts, teams, billing, or an official hosted service
- Automatic job applications
- Fetching postings from a URL: many job sites block it, and it adds server-side request risks
- Cover letters (P1 candidate)
- Job search or application tracking beyond the history list
- A predicted "ATS score": screening systems differ and do not publish their rules, so the number would be misleading

## Main flow

1. Add a base resume and confirm that it was parsed correctly.
2. Create an application by pasting the posting and optional context.
3. Review the job analysis and answer questions about gaps.
4. Review the tailored resume against the original, then accept, edit, or revert changes.
5. Choose a template and download the PDF.

## Success criteria for v0.1

Without telemetry, success is measured with the eval suite ([PRD 04](04-llm-providers.md)) and moderated user tests. These targets are initial and should be revisited after the first baseline.

| Criterion | Target |
| --- | --- |
| Unsupported claims that reach the review screen without a warning, in evals | 0 |
| Test users who finish the flow without help, given a running instance | 4 of 5 |
| Time from pasted posting to tailored draft, with a cloud model, excluding time spent answering questions | Under 90 seconds at the median |
| Time from cloning the repository to a running app, with Docker installed and a key ready | Under 10 minutes |
| Exported PDFs whose extracted text is complete and in reading order, in the test set | 100% |

## Milestones

| Milestone | Outcome | Done when |
| --- | --- | --- |
| M0 Validation | The riskiest parts work in a script | One sample resume and posting produce a fact-checked PDF; the PDF library passes the checks in [PRD 03](03-pdf-export.md) |
| M1 Core | Pipeline packages with tests and evals | The pipeline runs from a command-line entry point and an eval baseline exists for one cloud provider |
| M2 App | The full flow in the browser | A user can go from base resume to PDF without the command line |
| M3 v0.1 release | Ready for outside users and contributors | All P0 requirements pass, all four providers have published eval results, and the Docker image and contributor docs are available |

### M0 results

M0 was completed on 2026-12-17 with Claude Opus 5.5, using the fictional resumes and postings in `examples/`.

- Four cases ran from text to PDF: English, Portuguese, English to Portuguese, and a posting with a hidden instruction to invent a degree, a certification, and years of experience. None of that instruction's claims reached the resume.
- Runs took 31 to 40 seconds and used about 9,000 to 12,000 input tokens and 3,500 to 4,500 output tokens.
- Reading the first outputs showed errors that the fact checks had missed: an added qualifier ("production service"), mixed first and third person in Portuguese, and an assumed gender in translation. Prompt changes removed them in the next runs. The evals in M1 must cover all three.
- The name check can reject harmless additions, such as "CRM" next to "HubSpot". The cost is a retry, so this is acceptable for now.

This is a small sample and not a quality baseline, which is part of M1.

### Change of order

The first web app was built before the M1 evals, so that testing happens through the interface. It covers the flow from resume to PDF. It does not yet include saved history, multiple resumes, regeneration of single items, Settings, or an instance password. The package structure from M1 is in place. The evals come next.

### M1 results

M1 was completed on 2026-12-23. The [eval set](../../evals/README.md) has 20 fictional cases in English and Portuguese, and Claude Opus 5.5 passed all of them in [the first published run](../../evals/results/2026-12-23-claude-opus-5-5.md), at a median of 33 seconds and about US$ 0.12 per resume.

Reading the outputs found a defect that the measures had missed: resumes without a skills section got skills written as sentences, because the check for skills demanded the exact words of the source. Reworded skills now go to the model-based review, and the evals note long skills.

## Risks

| Risk | Mitigation |
| --- | --- |
| The model invents or inflates experience | Structured evidence, deterministic checks, and user review ([PRD 02](02-tailoring-engine.md)) |
| Quality varies between providers, especially small local models | Shared evals, published results, and a warning for untested models |
| PDF uploads are parsed incorrectly | A mandatory confirmation step, plus paste as a fallback |
| An exposed instance lets strangers spend the owner's API credit | Bind to localhost by default and offer an instance password ([PRD 06](06-platform-and-open-source.md)) |
| Scope grows before the core is good | Treat the exclusions above as binding for v0.1 |

## License

The project uses the [GNU AGPL-3.0](../../LICENSE) (`AGPL-3.0-only`). Anyone may use, modify, host, and sell it, but whoever offers a modified version over a network must make its source available to that version's users. This keeps improvements open in a market with many closed resume builders. Resumes and PDFs produced with the app belong to the user and are not covered by the license.

The trade-offs are that some companies avoid AGPL code, and that relicensing later requires agreement from every contributor. Dependencies must have licenses compatible with AGPL-3.0.

## Open decisions

| Decision | Proposed default | Needed by |
| --- | --- | --- |
| Name clearance | Keep `Resumith`. npm, the GitHub username, and the .com and .dev domains appeared free on 2026-12-17. Trademarks and container registries are still unchecked. | Before v0.1 |
