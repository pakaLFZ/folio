# Slides: LaTeX mathematics in text slots

## Demand

- "ask codex to give folio latex rendering, just like markdown" *(user, 2026-10-15)*

- The LGPL obligations of the PPTX converter are accepted: "yeah I am fine with that" *(user, 2026-10-15)*.

## Behaviour

- Any prose slot string that accepts folio markup also accepts `$...$` inline math and `$$...$$` display math: titles, subtitles, labels, captions, notes, text boxes, text/card/callout blocks, shape text and table cells. For example, `Barrier $E_\mathrm{B} = 0.51$ eV, $\Delta a$ in $\mathrm{\AA}$`. Code blocks show the exact source.
- `\$` means a literal dollar sign. A dollar without a matching delimiter remains literal text. A math span may cross a physical source line only when written as display math. Markup tokens inside math are LaTeX, not folio bold or subscript. Math in a styled span inherits that span's font size and colour.
- Display math occupies its own centred block and starts and ends a line even when adjacent prose is present. It may increase slot height or cause overflow; it never scales text to fit.
- KaTeX 0.19.0 (MIT) parses and renders math. Its CSS and fonts are bundled with the web build; no CDN is used. The shared slide HTML is used in Edit, View, thumbnails, print, PDF and `folio shot`, so measurements see the finished equations.
- KaTeX parse errors are fatal for a write. Compatibility-only strict notices are ignored so value-only core validation does not print; unsupported commands still produce KaTeX errors.
- A malformed paired expression is refused at write time with its slot's JSON Pointer, KaTeX's error and a repair hint. `folio check` gives FOLIO-SPEC-001 for a malformed expression already on disk. Table columns and cells are checked at their own paths. A lone dollar is ordinary prose so prices remain possible.
- On focus, a prose slot shows its stored source with `$` delimiters so the expression can be edited. On blur, it renders again. The existing selection toolbar and Slide tab gain no math controls. A failed save preserves the editable source for repair.
- PPTX math is native editable Office Math (OMML) within each text box or table cell. KaTeX's MathML is converted by `mathml2omml-plus` 0.6.4 (LGPL-3.0-or-later, a maintained fork with XML escaping fixes). Ordinary text remains editable DrawingML runs. If conversion fails, the source expression is emitted as editable text and the export report names the slide, slot and conversion error; an equation is never silently dropped or turned into a picture.
- Licence: folio stays Apache-2.0 and depends on `mathml2omml-plus` as an ordinary npm package. Any release that carries a copy of it inside folio's own package (the PyPI `folio-deck` `_dist`, a release tarball) ships the LGPL-3.0 text and a notice naming it, points to its source (github.com/lofcz/mathml2omml), and keeps it as its own unminified module under `node_modules/` so a user can replace it; it is never bundled into folio's own JavaScript.
- The server embeds slide JSON in the page bootstrap using a replacement callback: JavaScript replacement strings treat `$$` as one dollar. The slide view also passes original props through its context so json-render's value interpretation cannot change markup strings.
- `folio prompt` documents both delimiters and `\$` beside the existing markup syntax.

- Escape in a text, block or cell being edited puts back its source, formulas as `$...$`. It used to put back the drawn formula, and leaving the text then saved its letters without the formula (found and fixed 2026-12-26; `e2e/clipboard.mjs`).

## Never

- A CDN dependency, a rasterized equation in an otherwise editable text box, or font shrinking to fit.
- Rendering LaTeX in code blocks or a new Slide tab control.

## Status

- Implemented on branch `latex`; PowerPoint application round-trip has not been checked because no Office or LibreOffice installation is available here.

## Where it lives

`packages/core/src/markup.ts`, `writecheck.ts`, `catalog.ts`; `packages/web/src/slide/markupDom.ts`, prose slots and stylesheet; `packages/server/src/pptx/`; `e2e/latex.mjs`.

## Checks

Core parse/serialize, delimiter and escape tests; write refusal and on-disk warning tests; PPTX XML tests for editable math and fallback; isolated browser check for render, edit, overflow, print and download. `pnpm build:web`, `pnpm test`, `tsc -b`.
