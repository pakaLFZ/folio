# Slides: references by DOI

## Demand

- "paper cite I think use doi is a direct soluton that brings no bothers" and "go" *(user, 2026-12-26)*. Reading: a paper is named by its DOI and nothing else; folio writes the reference from the DOI's own record, with no paper library.

## Behaviour

- **The form** is the one the user's decks use: `Evans et al., Sci. Adv. 8, eade1473 (2022)`: author (two joined by `&`, more as `et al.`), journal, volume, first page or article number, year; an arXiv preprint `Leo et al., arXiv:2312.07852 (2023)`; a book its title and publisher. The text links to `https://doi.org/<DOI>` (inline link, `links.md`). A part the record does not hold is left out, never guessed.
- **A journal's name** is the record's short name, else its full name shortened word by word as ISO 4 does; a word the list does not know stays whole.
- **What counts as a DOI**: `10.xxxx/...`, `doi:...`, a doi.org address, or an arXiv id or address (`arXiv:2401.12345`; arXiv registers a DOI for each), when the pasted text is that alone.
- **Pasted on a slide** (Edit, no text being typed) the reference joins the slide's reference line after `; `. That line is a text holding only linked references, else a text at the slide's foot that names a year, else an empty caption there. With none, a 12 pt text box is made at the foot. A paper already on the line is not added twice.
- **Pasted while typing** the DOI's address goes in at once and becomes the reference when the answer comes; typing goes on after it. When the text was left before the answer, the saved text takes the reference. When the lookup fails, the address stays. In a block or a table cell a DOI stays text.
- **`folio cite <DOI> ... [--json]`** prints each reference as slide markup, for agents.
- **The lookup** asks doi.org for the paper's CSL-JSON record (content negotiation, https://citation.doi.org), which answers for every registry. The server asks, through `https_proxy` when it is set, once per paper; the registry takes about five requests a second, so a request told to wait is sent again. Only the DOI is sent.

## Never

- A reference written from memory, or a guessed volume, page or year.
- A paper library, an account or a private paper id.

## Where it lives

`packages/core/src/citation.ts` (the DOI in a text, the reference), `packages/server/src/references.ts` (the lookup, `GET /api/reference?paper=`), `packages/cli/src/citecmd.ts`, `packages/web/src/editor/referenceLine.ts` (where it goes), `referencePaste.ts`, `packages/web/src/slide/referenceLookup.ts` (while typing).

## Checks

`packages/core/test/citation.test.ts`, `packages/server/test/references.test.ts`, `packages/web/test/referenceLine.test.ts`, `e2e/clipboard.mjs` (on a slide, joined, while typing, left before the answer; the lookup is answered by the check). `folio cite` was run on eight real DOIs (2026-12-26).
