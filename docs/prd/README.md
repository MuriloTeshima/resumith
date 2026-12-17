# Resumith PRDs

Resumith tailors a resume to a specific job posting and exports it as a PDF. It is open source, self-hosted, and runs on the user's own LLM key.

| PRD | Covers | Depends on |
| --- | --- | --- |
| [00 Overview](00-overview.md) | Problem, users, scope, principles, milestones, open decisions | – |
| [01 Resume and job input](01-input-and-parsing.md) | Pasting, uploading, parsing, the resume schema | 04 |
| [02 Tailoring engine](02-tailoring-engine.md) | Job analysis, gap questions, rewriting, fact checks | 01, 04 |
| [03 PDF export](03-pdf-export.md) | Templates, page limits, machine-readable output | 01 |
| [04 LLM providers](04-llm-providers.md) | Provider abstraction, configuration, cost, evals | – |
| [05 Web app](05-web-app.md) | User flow, screens, states, accessibility | 01, 02, 03 |
| [06 Platform and open source](06-platform-and-open-source.md) | Architecture, data, security, deployment, contributing | – |

**Status of all PRDs:** Draft

## Conventions

- Requirements have stable IDs such as `TAIL-03`. Reference them in issues and pull requests, and never reuse a retired ID.
- **P0** is required for v0.1. **P1** is planned for a release after v0.1. **P2** is an idea with no commitment.
- A change in product behavior updates the relevant PRD in the same pull request.
- Libraries named in these documents are starting choices. Replacing one requires a short decision record in `docs/adr/`.
