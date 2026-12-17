# PRD 06: Platform and Open Source

## Goal

Keep Resumith easy to run, safe by default, and possible to maintain with volunteer contributors, without blocking a hosted version later.

## Architecture

A TypeScript monorepo with one deployable Next.js app. Business logic lives in packages that do not depend on Next.js.

```text
apps/
  web/          Next.js interface, API routes, and dependency setup
  cli/          Command line
packages/
  core/         Resume schema, pipeline, fact checks, interfaces
  llm/          Provider integrations and fake client
  documents/    PDF and DOCX text extraction
  templates/    PDF templates and rendering
  db/           Database schema, migrations, repositories
evals/          Fictional dataset and eval runner
docs/           PRDs, decision records, guides
```

Dependency rules, enforced in CI:

- `core` imports no other workspace package. It defines interfaces for the LLM client, storage, and job runner, and the other packages implement them.
- Packages never import from `apps/web`.
- Only `llm` imports an LLM SDK, and only `db` imports a database library.

### Starting choices

| Area | Choice | Reason |
| --- | --- | --- |
| Monorepo | pnpm workspaces with Turborepo | Common and fast |
| Validation | Zod | One schema for types, API input, and LLM output |
| Database | SQLite with Drizzle | No separate service to run |
| Interface | Tailwind CSS with native HTML controls | Accessible by default and few dependencies. Add a component library when a control needs one. |
| Progress updates | Server-sent events | Simpler than WebSockets for one-way updates |
| Tests | Vitest and Playwright | Unit and browser coverage |

## Scaling path

v0.1 serves one user per instance. These boundaries let it grow without rewriting the pipeline:

| Concern | v0.1 | Hosted version |
| --- | --- | --- |
| Jobs | Runner inside the app process, with state in the database | Queue with separate workers |
| Database | SQLite | PostgreSQL |
| Files | Local volume | Object storage |
| Identity | One implicit owner | Accounts |
| LLM keys | Environment variables | Encrypted keys per user, or managed usage |

To prepare for this, every stored record has an owner ID from the first migration, and pipeline steps are safe to run again. Moving to PostgreSQL will still need its own schema and migrations. Nothing else for the hosted version is built in v0.1.

## Data model

| Entity | Contents |
| --- | --- |
| BaseResume | Name, language, source text, structured resume, confirmation date |
| Evidence | Base resume, question, answer |
| Application | Base resume, company, title, posting, context, status |
| Run | Application, current step, step results, status, error |
| ResumeVersion | Application, tailored resume, sources, warnings, prompt versions, model |
| Export | Resume version, template, page size, file |
| LlmCall | Run or base resume, step, provider, model, tokens, duration, status |

Each application keeps a snapshot of the base resume it used, so later edits do not change past results.

## Requirements

### Security and privacy

| ID | Priority | Requirement |
| --- | --- | --- |
| PLAT-01 | P0 | Publish the Docker port on localhost only by default. |
| PLAT-02 | P0 | Support an optional instance password through an environment variable. The documentation must require it, along with HTTPS, for any instance reachable from a network. |
| PLAT-03 | P0 | Send no telemetry, and load no fonts, scripts, or images from other servers. |
| PLAT-04 | P0 | Keep resume and posting content out of logs. |
| PLAT-05 | P0 | Treat uploads as untrusted: limit size, pages, and processing time, guard against decompression attacks, and never serve them as HTML. |
| PLAT-06 | P0 | Protect state-changing requests from cross-site requests, and set a strict content security policy. |
| PLAT-07 | P0 | Let the user export all data and delete all data from Settings. |
| PLAT-08 | P0 | Scan dependencies for known vulnerabilities in CI, and publish a security policy with a private reporting channel. |

### Deployment and operations

| ID | Priority | Requirement |
| --- | --- | --- |
| PLAT-09 | P0 | Start with `docker compose up`, given one provider key or a reachable Ollama server. |
| PLAT-10 | P0 | Publish images for amd64 and arm64, running as a non-root user. |
| PLAT-11 | P0 | Keep all persistent data in one volume, and document backup and restore. |
| PLAT-12 | P0 | Run migrations at startup, after backing up the database file. |
| PLAT-13 | P0 | Validate configuration at startup and name any invalid variable without printing its value. |
| PLAT-14 | P0 | Mark interrupted runs after a restart and let the user resume them. |
| PLAT-15 | P0 | Provide a health check endpoint. |

Serverless platforms are not supported in v0.1, because the app needs a persistent disk and runs jobs in its own process.

### Open source

| ID | Priority | Requirement |
| --- | --- | --- |
| PLAT-16 | P0 | Include the AGPL-3.0 license, a link to the source code in the app, a README, contributing guide, code of conduct, and issue and pull request templates. |
| PLAT-17 | P0 | Provide one command to set up development. The app must run without an API key by using the fake LLM client. |
| PLAT-18 | P0 | Write step-by-step guides for adding a template, a provider, and a resume language. |
| PLAT-19 | P0 | Run type checks, linting, unit tests, browser tests, and a build on every pull request, with no secrets required. |
| PLAT-20 | P0 | Use semantic versioning, a changelog, and documented breaking changes. |
| PLAT-21 | P0 | Record significant technical decisions in `docs/adr/`. |

## Testing

| Level | Covers |
| --- | --- |
| Unit | Fact checks, schema, keyword coverage, date handling |
| Integration | Pipeline with the fake client, repositories with a real SQLite file, migrations |
| PDF | Text extraction and visual snapshots for each template |
| Browser | Main flow, error states, accessibility |
| Evals | Output quality with real models, run on demand |

Fact checks are the most important code in the project. Each rule needs tests for what it must catch and what it must allow.

## Acceptance criteria

- On a clean machine with Docker, following only the README leads to a running app.
- Stopping the container during a run and starting it again loses no completed step.
- A contributor without an API key can run the app and the full CI test suite locally.
- With network access limited to the LLM provider, every feature works.
