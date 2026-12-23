# Resumith

Resumith tailors your resume to a specific job posting and exports it as a PDF, without inventing facts. It runs on your own machine with your own LLM key.

**Status:** early development. The web app and the command line work with Anthropic models. Saved history, other providers, more templates, and a Docker image are planned in the [PRDs](docs/prd/README.md).

## How it works

1. Reads your resume and checks that every parsed value appears in the original.
2. Extracts what the job asks for and compares it with your experience.
3. Rewrites the resume. Every statement must cite the part of your resume it came from.
4. Checks each statement. Invented numbers, tools, and names are caught by code, and a second model call looks for exaggeration. Whatever fails is corrected, replaced with your original text, or removed.
5. Exports a PDF and a report of what changed and why.

Employers, job titles, dates, education, and contact details are copied from your resume and never written by the model. The checks can still miss subtle exaggeration, so read the result before you send it.

## Run it

You need Node.js 22.9 or later and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev:example   # bundled example with fixed responses, no key needed
```

To use your own resume, sign in with Anthropic's `ant auth login`, or copy `.env.example` to `.env` and add an API key. Usage is billed to your Anthropic account. Then start the app and open http://localhost:3000:

```sh
pnpm build
pnpm start
```

The app has no login and accepts connections only from your own computer. Do not expose it to a network.

### Command line

```sh
pnpm cli --resume personal/resume.pdf --job personal/job.md
```

The results go to `out/`: `resume.pdf`, `report.md`, and `result.json`. Git ignores both `out/` and `personal/`. Run `pnpm cli --help` for all options.

## Privacy

Your resume and the posting are sent to Anthropic and nowhere else. There is no telemetry. The web app keeps your work in the browser tab and deletes it when you close the tab. Contact details are sent only in the step that reads your resume.

## Development

```sh
pnpm dev         # web app with live reload
pnpm test
pnpm typecheck
pnpm evals       # output quality with a real model; uses your Anthropic credit, see evals/README.md
pnpm e2e         # browser tests; first run: cd apps/web && pnpm exec playwright install chromium-headless-shell
```

| Folder | Contents |
| --- | --- |
| `packages/core` | Resume schema, pipeline steps, prompts, fact checks |
| `packages/llm` | Anthropic client, and a fake client for tests |
| `packages/documents` | Text extraction from PDF and DOCX |
| `packages/templates` | PDF template |
| `apps/web` | Next.js app |
| `apps/cli` | Command line |
| `evals` | Fictional cases and the runner that grades them |

The tests need no key. Use only fictional people in examples and tests.

## License

[AGPL-3.0](LICENSE)
