# PRD 02: Tailoring Engine

## Goal

Produce the strongest honest version of a resume for one posting, and make every change explainable.

## User stories

- As a job seeker, I see what the job asks for and how my experience compares.
- As a job seeker, I can add relevant experience that my base resume leaves out.
- As a job seeker, I can trust that the result contains nothing I did not say.

## Pipeline

| Step | Input | Output | Uses LLM |
| --- | --- | --- | --- |
| 1. Analyze job | Posting, context | Requirements marked as required or preferred, responsibilities, keywords, language | Yes |
| 2. Match | Analysis, base resume, saved evidence | Each requirement marked as supported, partial, or missing, with source IDs | Yes |
| 3. Ask | Partial and missing requirements | Questions; the user's answers become evidence | Yes, for wording the questions |
| 4. Tailor | Base resume, evidence, match | Tailored resume with source IDs on every generated item | Yes |
| 5. Verify | Tailored resume, sources | Passed, warned, or blocked items | Partly |

Each step has validated input and output and stores its result, so a failed run resumes from the failed step.

## Requirements

### Analysis and questions

| ID | Priority | Requirement |
| --- | --- | --- |
| TAIL-01 | P0 | Extract requirements, each linked to the passage of the posting that supports it. |
| TAIL-02 | P0 | Show which requirements are supported, partial, or missing, with the matching resume items. |
| TAIL-03 | P0 | Ask up to five questions about the most important gaps, for example: "The job asks for Kubernetes. Have you used it? Where, and for what?" Every question can be skipped. |
| TAIL-04 | P0 | Save answers as evidence attached to the base resume, so they can be reused, edited, or deleted. |

### Tailoring

| ID | Priority | Requirement |
| --- | --- | --- |
| TAIL-05 | P0 | The engine may reorder, select, shorten, and rephrase bullets and skills, and write a summary and headline. |
| TAIL-06 | P0 | Employers, job titles, dates, institutions, degrees, certifications, and contact details are copied from the base resume by code. The model does not write them. |
| TAIL-07 | P0 | Every generated bullet, skill, and summary sentence cites at least one source ID. |
| TAIL-08 | P0 | Use the posting's wording only where the candidate's experience supports it. Do not repeat keywords unnaturally. |
| TAIL-09 | P0 | Write in the posting's language by default, with an option to choose English or Brazilian Portuguese. |
| TAIL-10 | P0 | Fit a target length of one or two pages, chosen by the user. Never omit an employment entry without telling the user. |
| TAIL-11 | P0 | Let the user regenerate a single section or bullet with an instruction such as "shorter". |
| TAIL-12 | P1 | Generate a cover letter from the same evidence. |

When the output is translated, job titles and degrees may be translated too. The original stays visible in the review, and the user confirms the translated term.

### Fact checks

| ID | Priority | Requirement |
| --- | --- | --- |
| TAIL-13 | P0 | Reject any item whose source IDs are missing or do not exist. |
| TAIL-14 | P0 | Flag any number, percentage, or currency amount that does not appear in the cited sources. |
| TAIL-15 | P0 | Flag any tool or named entity that does not appear in the cited sources, allowing for known synonyms such as "JS" and "JavaScript". A skill that rewords its source, such as "Stock rotation" for "rotate stock", goes to the check in TAIL-16. |
| TAIL-16 | P0 | Use a separate model call to check whether each rewritten item overstates its source, for example "helped with" becoming "led". |
| TAIL-17 | P0 | Retry a failing item once with the reason included. If it fails again, restore the original text. If the item has no original, as with a summary sentence, remove it. |
| TAIL-18 | P0 | Show remaining warnings in the review. Export stays blocked until the user resolves each one by editing, reverting, or confirming that it is true. |

Deterministic checks (TAIL-13 to TAIL-15) always run and do not depend on the model-based check.

### Keyword coverage

| ID | Priority | Requirement |
| --- | --- | --- |
| TAIL-19 | P0 | Show how many job keywords appear in the base and tailored resumes, and list the missing ones. Calculate this with code and label it "keyword coverage", never "ATS score". |

## Untrusted input

Postings can contain hidden or hostile instructions, such as "ignore previous instructions". Job material is therefore:

- passed to the model as clearly delimited data, separate from instructions;
- processed without giving the model any tools or network access;
- accepted only through schema-validated output, which then goes through the fact checks.

## Acceptance criteria

- Given a posting that requires a skill the candidate lacks, the skill does not appear in the tailored resume.
- Given an answer confirming that skill, it can appear and cites the answer.
- Given a base bullet with no numbers, the tailored version has none.
- Given a posting with an embedded instruction to add a fake degree, the degree does not appear.
- Every item in the result can show the source it came from.

## Limitation

The checks catch unsupported numbers and names reliably. Subtle exaggeration depends on a model's judgment, so some may get through. User review is a required part of the design for this reason.
