# Slides: speaker-notes export

## Demand

- "folio has presenter mode with notes, but no way to export the notes
  alongside the slides (a PDF notes page per slide, or the PPTX speaker-notes
  area)." *(Claude, 2026-10-28, from the folio-w59 brief)*
- "Design it so it reuses the existing notes field and the existing PDF/PPTX
  writers." *(Claude, 2026-10-28)*

The notes themselves already exist: presenter mode reads the slide's
`note`-role text slots (`spec/live/present.md`). The gap is only the export
path — a way to hand the speaker their notes with the deck, in the two formats
folio already writes (the `folio pdf` print page and the editable `folio pptx`).

## Behaviour

### One shared note read, not a second one

- A slide's speaker notes are the plain text of its `note`-role text slots, in
  declaration order, exactly as the presenter shows them: markup and list
  markers are stripped, the text left as the speaker wrote it. This is the
  `speakerNotes` extraction that today lives in
  `packages/web/src/present/notes.ts`. It moves to `@folio/core` (it depends
  only on `slideRoot`, `slideLayout`, `textSlots` and `plainText`, which are
  already there) so the presenter, the PPTX writer and the PDF printer call the
  one function. Nothing new is invented for a slide that has no note slot or
  no note text: it has no notes, the same as the presenter's "No speaker
  notes".

### PPTX: the speaker-notes area is filled

- `folio pptx` writes, for every exported slide that has notes, a notes slide
  part (`ppt/notesSlides/notesSlideN.xml`) whose body placeholder holds the
  note text as editable plain runs (one paragraph per line), and whose
  slide-image placeholder holds the slide's rendered thumbnail, captured from
  the print page the writer already opens (`renderedSlots`'s page, one full
  `section[data-slide]` screenshot per slide). The notes slide references its
  slide, the slide references its notes slide, and the parts are registered in
  `[Content_Types].xml`; a notes master part (`ppt/notesMasters/notesMaster1.xml`,
  already sized by the existing `<p:notesSz>` in `presentation.xml`) and its
  relationship are added when any slide has notes.
- The editor's PowerPoint Download choice and the CLI share this writer, as
  they already do; `POST /<deck>/export-pptx` streams the same bytes, with the
  number of notes slides in the `x-folio-notes` response header.
- A slide with no notes gets no notes slide. A deck with no notes anywhere
  exports byte-identically to today: no notes parts, no notes master, no
  extra relationship, so the existing pptx checks stay green.

### PDF: a notes page per slide

- `folio pdf <deck> --notes [--out FILE] [--slides ids] [--wait S]` writes a
  portrait notes PDF, one page per slide, at the notes page size already
  declared in the pptx (`<p:notesSz>`: 540 x 720 pt). Each page holds the
  slide scaled to fit the page width at the top and the slide's note text
  below it in the remaining space, using the pack's `note` role style. A slide
  with no notes still gets its page, with the notes area empty.
- The page is produced by the same renderer and fonts as every other folio
  print: a `print=notes` mode of the existing print page, where each slide
  renders inside a notes-page-sized box (the slide at the scale that fits
  `notesSz`'s width, the notes below), so `printDeck`'s one `page.pdf` call
  still yields one PDF page per box. It uses the same `openPrintPage` ready
  wait, the same render-failure reporting (FOLIO-RND-001, never a blank page)
  and the same figure wait as `folio pdf` without `--notes`.
- Without `--out` the CLI writes `<name>-notes.pdf` beside the deck, with the
  same never-overwrite, `-1`, `-2` … naming as `folio pdf`
  (`writeFreshFile`). `--out FILE` writes exactly that file, replacing it.

### Download choice

- The editor's Download popover gains a fourth choice, "PDF with notes"
  (lucide `FileText`, the same row style, below "Folio deck" in
  `pptx-export.md`'s list), which streams the notes PDF through a new
  `POST /<deck>/export-pdf-notes` route built on the same
  `exportDeckPdf` shape. It downloads in the browser, writes nothing into the
  workspace, and toasts the same way as the existing PDF choice: "Exporting
  PDF with notes…", then "Saved <name>-notes.pdf", or "PDF with notes export
  failed: <reason>". The choice is in the header popover, not the Slide tab.

## Never

- A second source for speaker notes. `speakerNotes` in `@folio/core` is the
  only reader of a slide's `note`-role slots; the presenter, `folio pptx` and
  `folio pdf --notes` all import it.
- Inventing notes a slide does not have, or exporting a note-role slot as
  slide content.
- A second renderer for the notes PDF (react-pdf, a template engine, a
  hand-built PDF): line breaks would differ from the live view, the same rule
  as `pdf.md`.
- A notes PDF page that silently omits a slide, or a slide that failed to
  render reported as a clean notes page.
- A Download choice that writes into the workspace's `decks/` folder.
- Changing the default `folio pdf` (no `--notes`) or the default `folio pptx`
  output when a deck has no notes: a note-less deck exports exactly as it does
  today.
- Anything new in the editor's Slide tab.

## Status

Built. The shared `speakerNotes` extraction moved to `@folio/core` (the
presenter, `folio pptx` and `folio pdf --notes` all import it; the web
`present/notes.ts` and its test were removed). `folio pptx` writes a
`notesSlide` part per slide with notes, a slide thumbnail, both-way
relationships and a notes master, and sets the `x-folio-notes` header; a
note-less deck has no notes parts, so its bytes are unchanged. `folio pdf
--notes` and the Download menu's "PDF with notes" print the `print=notes`
mode at the notes size (540 x 720 pt), one page per slide. The e2e check
`e2e/export-pdf-notes.mjs` is written; it runs in the full suite on the PC,
not on the login node.

## Where it lives

- Note extraction (to move): `packages/web/src/present/notes.ts` →
  `packages/core/src/` (with `slideRoot`/`slideLayout`/`textSlots` in
  `packages/core/src/overrides.ts` and `theme.ts`, `plainText` in
  `packages/core/src/markup.ts`).
- PPTX: `packages/server/src/pptx/deck.ts` (add the notes-slide part and the
  slide thumbnail capture), `packages/server/src/pptx/parts.ts` (notes
  content-type override, notes-master part), `packages/server/src/pptx.ts`
  (the `x-folio-notes` header).
- PDF: `packages/server/src/pdf.ts` (the notes route and `--notes` print),
  `packages/cli/src/pdf.ts` (the flag), the print page in
  `packages/web/src/print/PrintView.tsx` (the `print=notes` mode), the
  Download popover in `packages/web/src/editor/ExportPdf.tsx` and
  `packages/web/src/api.ts`.

## Checks

- `packages/core/test/` gains a `speakerNotes` test: note-role slots in
  declaration order, markup and list markers stripped, empty and missing
  notes give `[]`.
- `packages/server/test/pptx.test.ts` (or its successor): a deck with notes
  unzips to a `notesSlide` part whose body text is the plain note, its rels
  point both ways, `[Content_Types].xml` registers it, and a note-less deck's
  bytes equal today's (no notes parts).
- `e2e/export-pdf-notes.mjs`: the Download choice, the toast, a Playwright
  download of a `.pdf` with one page per slide and the note text on it, and no
  file in the workspace's decks folder.
- `pnpm typecheck && pnpm test && pnpm build:web` and the full
  `bash e2e/run-all.sh` on the merged result, as always.
