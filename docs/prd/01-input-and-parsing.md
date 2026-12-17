# PRD 01: Resume and Job Input

## Goal

Turn whatever the user has into a structured base resume that the rest of the system can trust, and collect the job material with as little effort as possible.

## User stories

- As a job seeker, I upload my current resume once and reuse it for every application.
- As a job seeker, I fix parsing mistakes before they spread to my tailored resumes.
- As a job seeker, I paste the posting along with notes about the company, so the result reflects everything I know.

## Requirements

### Base resume

| ID | Priority | Requirement |
| --- | --- | --- |
| INPUT-01 | P0 | Accept pasted plain text or Markdown. |
| INPUT-02 | P0 | Accept PDF and DOCX uploads up to 5 MB. Check the file's content as well as its extension. |
| INPUT-03 | P0 | When a PDF has no extractable text, explain that it looks like a scan and offer the paste option. |
| INPUT-04 | P0 | Convert the text to the structured schema below. Copy facts without rewriting or improving them. |
| INPUT-05 | P0 | Show the parsed result beside the source text. The user must confirm it before first use and can edit any field. |
| INPUT-06 | P0 | List source text that could not be placed in the schema. Never drop it silently. |
| INPUT-07 | P0 | Support several base resumes, each with a name and a language. |
| INPUT-08 | P1 | Import and export the [JSON Resume](https://jsonresume.org) format. |
| INPUT-09 | P2 | Read scanned PDFs with OCR. |

### Job material

| ID | Priority | Requirement |
| --- | --- | --- |
| INPUT-10 | P0 | Accept the job posting as pasted text. This is the only required field. |
| INPUT-11 | P0 | Accept optional context: company information, recruiter messages, or instructions such as "emphasize leadership". |
| INPUT-12 | P0 | Detect company, job title, and posting language, and let the user correct them. |
| INPUT-13 | P0 | Warn when the text is too short to be a posting or exceeds the configured model's limit. Never truncate silently. |
| INPUT-14 | P0 | Keep the original posting with the application, because postings are often taken down. |

## Resume schema

The schema lives in `packages/core` and is the contract between parsing, tailoring, and rendering.

| Section | Fields |
| --- | --- |
| Basics | Name, headline, email, phone, location, links |
| Summary | Text |
| Experience | Employer, title, location, start date, end date, bullets |
| Projects | Name, link, dates, bullets |
| Education | Institution, degree, field, dates, details |
| Skills | Groups with a name and a list of skills |
| Certifications | Name, issuer, date |
| Languages | Language, level |
| Custom sections | Title, bullets |

Rules:

- Every entry, bullet, and skill has a stable ID. The tailoring engine uses these IDs to cite its sources.
- Dates keep the precision of the source: a resume that says "2021" must not become "January 2021".
- Missing values stay empty and are never guessed.
- The schema has a version number, and stored resumes are migrated when it changes.

## Acceptance criteria

- Given a text-based PDF from the test set, employers, titles, dates, and degrees match the source exactly.
- Given a scanned PDF, the user sees the explanation and the paste option, and no LLM call is made.
- Given a resume with an unusual section, its content appears in a custom section or in the unplaced list.
- A base resume that has not been confirmed cannot be used to create an application.

## Notes

- Two-column PDFs are the most likely source of scrambled text. The test set must include several.
- Parsing happens once per base resume, so the added cost does not repeat with each application.
