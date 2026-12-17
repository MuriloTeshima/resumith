# PRD 03: PDF Export

## Goal

Export a clean, professional PDF that people read easily and software extracts correctly.

## Requirements

| ID | Priority | Requirement |
| --- | --- | --- |
| PDF-01 | P0 | Render a PDF from the resume schema. Templates never call the LLM or change content. |
| PDF-02 | P0 | Ship two single-column templates: Classic (serif, traditional) and Modern (sans serif, restrained color). |
| PDF-03 | P0 | Output real, selectable text whose extraction order matches the reading order. |
| PDF-04 | P0 | Embed fonts that cover English and Portuguese characters and allow redistribution. |
| PDF-05 | P0 | Avoid elements that commonly break text extraction: text inside images, tables used for layout, icons without text, and contact details in page headers or footers. |
| PDF-06 | P0 | Support A4 and US Letter. Default to A4 for Portuguese and Letter for English. |
| PDF-07 | P0 | Keep an entry's heading with its first bullet, and never leave a section title alone at the bottom of a page. |
| PDF-08 | P0 | Show the page count, and warn when the content exceeds the target. Suggest what to cut, and never shrink text below 10 pt to make it fit. |
| PDF-09 | P0 | Make the preview the actual PDF, so the preview and download cannot differ. |
| PDF-10 | P0 | Name files `name-company-title.pdf`, with safe characters only, and set the PDF's title, author, and language. |
| PDF-11 | P0 | Include no Resumith branding, visible or in metadata. |
| PDF-12 | P0 | Translate section titles and format dates in the resume's language. |
| PDF-13 | P1 | Let the user choose an accent color, spacing density, and section order. |
| PDF-14 | P1 | Export DOCX, which some application forms require. |
| PDF-15 | P2 | Load templates from external packages. |

## Technical approach

Use `@react-pdf/renderer`. Templates are React components, which keeps them approachable for contributors, and it does not need a browser in the Docker image.

| Alternative | Advantage | Reason it is not the default |
| --- | --- | --- |
| HTML printed by headless Chromium | Full CSS and stronger tagged-PDF support | Larger image and higher memory use |
| Typst | Excellent typography | Contributors would have to learn another language |
| LaTeX | Mature, familiar resume templates | Very large install, and user text needs careful escaping |

The library passed the M0 checks for PDF-03, PDF-04, and PDF-07. It does not produce tagged PDFs. See [ADR 0001](../adr/0001-pdf-library.md).

## Template contract

A template is a folder with a component, metadata, and a preview image. It receives a resume, a locale, a page size, and style options. Adding one must not require changes outside its folder, except for one line in the template registry.

## Acceptance criteria

- For every template, language, and page size, text extracted from the PDF contains every resume item in reading order. CI checks this.
- Visual snapshot tests cover short, typical, and long resumes.
- Very long words and URLs, empty sections, and accented characters do not break the layout.
- Rendering a two-page resume takes under 3 seconds on a typical laptop.
