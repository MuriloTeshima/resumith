# ADR 0001: Use @react-pdf/renderer for PDF export

**Status:** Accepted

## Context

[PRD 03](../prd/03-pdf-export.md) proposed `@react-pdf/renderer`, on condition that it passed checks for text extraction, fonts, and page breaks. The fallback was headless Chromium.

## Results

| Check | Result |
| --- | --- |
| Text is complete and in reading order (PDF-03) | Passed on two-page resumes in English and Portuguese |
| Fonts are embedded and cover Portuguese (PDF-04) | Passed with Source Serif 4, under the SIL Open Font License |
| Headings stay with their content (PDF-07) | Passed with page breaks at varied positions |
| Tagged PDF for screen readers | Not produced: the files have no structure tree |

These checks run in `test/pdf.test.ts`.

## Decision

Use `@react-pdf/renderer`.

## Consequences

- The app does not need a browser in its Docker image.
- PDFs have selectable text in the correct order but no accessibility tags. If tags become a requirement, revisit headless Chromium.
- The library hyphenates words by default, which corrupts extracted text. Hyphenation is off, except for words of more than 60 characters, which would otherwise be cut off. Breaking one can add a visible hyphen, so very long URLs should be shortened.
