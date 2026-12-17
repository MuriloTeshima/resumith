# Resumith

Resumith tailors your resume to a specific job posting and exports it as a PDF, without inventing facts. It runs on your own machine with your own LLM key.

**Status:** early development. Today it is a command-line prototype that works with Anthropic models. The web app and other providers are planned in the [PRDs](docs/prd/README.md).

## How it works

1. Reads your resume and checks that every parsed value appears in the original.
2. Extracts what the job asks for and compares it with your experience.
3. Rewrites the resume. Every statement must cite the part of your resume it came from.
4. Checks each statement. Invented numbers, tools, and names are caught by code, and a second model call looks for exaggeration. Whatever fails is corrected, replaced with your original text, or removed.
5. Exports a PDF and a report of what changed and why.

Employers, job titles, dates, education, and contact details are copied from your resume and never written by the model. The checks can still miss subtle exaggeration, so read the result before you send it.

## Try it

You need Node.js 22.9 or later and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm m0 --fake   # bundled example with fixed responses, no key needed
```

To use your own resume, sign in with Anthropic's `ant auth login`, or copy `.env.example` to `.env` and add an API key. Usage is billed to your Anthropic account.

```sh
pnpm m0 --resume personal/resume.md --job personal/job.md
```

The results go to `out/`: `resume.pdf`, `report.md`, and `result.json`. Git ignores both `out/` and `personal/`. Run `pnpm m0 --help` for all options, including the output language and page count.

## Privacy

Your resume and the posting are sent to Anthropic and nowhere else. There is no telemetry. Contact details are sent only in the step that reads your resume.

## Development

```sh
pnpm test
pnpm typecheck
```

The tests need no key. Use only fictional people in examples and tests.

## License

[AGPL-3.0](LICENSE)
