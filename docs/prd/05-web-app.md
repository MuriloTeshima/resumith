# PRD 05: Web App

## Goal

Take the user from a pasted posting to a PDF they trust, with clear progress and an easy way to check each change.

## Screens

| Screen | Purpose | Main content |
| --- | --- | --- |
| Applications (home) | Find past work or start a new application | List with company, title, date, and status; "New application" button |
| Base resumes | Manage resumes | List, upload or paste, parse review, editor, saved evidence |
| New application | Enter the job | Base resume, posting, optional context, language, target length |
| Analysis | Understand the fit | Requirements by status, gap questions |
| Review | Check and edit the result | Original and tailored versions, sources, warnings, keyword coverage |
| Export | Download the PDF | PDF preview, template, page size |
| Settings | Configure the instance | Provider, model, connection test, data export and deletion |

## Requirements

### Flow

| ID | Priority | Requirement |
| --- | --- | --- |
| WEB-01 | P0 | On first use, guide the user through provider setup, base resume, and first application, in that order. |
| WEB-02 | P0 | Show which pipeline step is running. Do not show a made-up percentage. |
| WEB-03 | P0 | Continue a run on the server when the page is reloaded or closed, and show its current state on return. |
| WEB-04 | P0 | Save drafts and edits automatically, and show the save status. |
| WEB-05 | P0 | Let the user skip all gap questions at once. |

### Review

| ID | Priority | Requirement |
| --- | --- | --- |
| WEB-06 | P0 | Show original and tailored text side by side, with changes highlighted. On small screens, switch between them. |
| WEB-07 | P0 | Let the user edit, revert, or regenerate each item, and undo the last action. |
| WEB-08 | P0 | Show the sources of any generated item on request. |
| WEB-09 | P0 | List removed and shortened items, with an option to restore each one. |
| WEB-10 | P0 | Show warnings next to the item, with the reason and the available actions. Disable export until all are resolved, and say why. |
| WEB-11 | P0 | Keep each full generation as a version. Never overwrite manual edits without asking. |

Text the user writes by hand is treated as true and is not fact-checked.

### History

| ID | Priority | Requirement |
| --- | --- | --- |
| WEB-12 | P0 | Reopen a past application with its posting, versions, and exports. |
| WEB-13 | P0 | Duplicate an application as the starting point for a similar job. |
| WEB-14 | P0 | Let the user set a status: draft, sent, interview, rejected, or offer. |
| WEB-15 | P0 | Delete an application and everything linked to it, after confirmation. |

### Quality

| ID | Priority | Requirement |
| --- | --- | --- |
| WEB-16 | P0 | Meet WCAG 2.2 AA, including full keyboard use. Never show changes or warnings by color alone. |
| WEB-17 | P0 | Support current versions of Chrome, Firefox, Safari, and Edge. Optimize for desktop and remain usable on phones. |
| WEB-18 | P0 | Ship the interface in English, with all text in translation files. |
| WEB-19 | P1 | Add a Brazilian Portuguese interface. |
| WEB-20 | P1 | Add a dark theme. |

The interface language and the resume language are independent.

## Error states

| Situation | What the user sees |
| --- | --- |
| No provider configured | Setup instructions with the exact environment variable to set |
| Invalid key or no credit | The provider's problem in plain language and a link to Settings |
| Provider unavailable or rate limited | Automatic retries with status, then a "Try again" button that resumes from the failed step |
| Invalid model response after a retry | A suggestion to try again or use a recommended model |
| File cannot be read | The reason and the paste option |
| Posting exceeds the model's limit | By how much, and a prompt to shorten it |

No error may discard text the user entered.

## Acceptance criteria

- A browser test completes the main flow with the fake LLM client, from an empty instance to a downloaded PDF.
- Reloading during any pipeline step loses no data and starts no second run.
- The main flow can be completed with a keyboard only, and automated accessibility checks report no violations.
