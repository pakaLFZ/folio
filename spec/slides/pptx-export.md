# Slides: editable PowerPoint export

## Demand

- "implement a pptx export mode, so that download default show a popover asking pdf or pptx" *(user, 2026-10-13)*.
- "ask codex so that special block export as image in ppt" *(user, 2026-10-13)*.
- "add a option to the download button so that user can download folio deck copies as well" *(user, 2026-10-13)*.
- "also improve export as round corner has poor export" *(user, 2026-12-01)*; asked which export, the user chose "PPTX: wrong radius": rounded shapes or boxes come out in PowerPoint with the wrong corner size, or square.

## Behaviour

- The editor's Download control opens a popover of choices, in this order: PDF, PowerPoint (.pptx), Folio deck (.folio.zip), Folio deck with comments (.folio.zip), Folio deck with PDF (.folio.zip) and PDF with notes (lucide `FileArchive` for the folio deck rows, the same row style). Choosing any starts a browser download; Escape and clicking away close it. ~~two-choice popover: PDF and PowerPoint (.pptx)~~ (superseded by the folio deck item, 2026-10-13).
- Folio deck (.folio.zip) downloads the same archive `folio deck export <deck>` writes with its defaults (hook cache in, comments and PDF out; see `deck-export.md`), named `<deck-folder>.folio.zip`, streamed from `POST /<deck>/export-folio` and never written into the deck folder or the workspace. It waits for no hook: a hooked slot not yet drawn is a note in the manifest, as on the CLI.
- Folio deck with comments and Folio deck with PDF stream the same archive with `?comments=1` and `?pdf=1` respectively; the with-PDF choice prints the deck first (waiting for hook figures) and carries `<deck-folder>.pdf` in the zip. Both are named `<deck-folder>.folio.zip`.
- `folio pptx <deck> [--out FILE] [--slides ids]` writes a PowerPoint deck in slide order and reports approximations.
- The export contains the pack's master, layouts, backgrounds and decorations, plus one slide for each selected deck slide. Plain text slots, pictures, tables and shapes remain editable objects. Text retains its declared font size; it never shrinks to fit.
- Code blocks are captured from the print page as high-resolution pictures with source in PowerPoint alt text. Text, card and callout blocks export as editable text runs with run properties (`rich-text.md`). *Superseded 2026-10-13: every block used to be a picture.*
- The server sends PPTX bytes as an attachment from `POST /<deck>/export-pptx`, without creating a deck file. The Download menu asks with `?link=1` and the browser fetches the file from a short-lived link (`export-speed.md`, 2026-12-01).
- Any object represented by a rendered picture instead of a native object is named in the export report.
- A draft (`spec/slides/drafts.md`) is left out of the pptx export, like the print page and `folio shot`: never a slide object, never an approximation. `folio pptx` reports each as `left out: <slide>/<slot> (draft)`.

- **Rounded corners keep their size.** Every element the editor draws with rounded corners is a PowerPoint `roundRect` whose corner is written out: `<a:avLst><a:gd name="adj" fmla="val N"/></a:avLst>`, N = radius / min(width, height) x 100000, rounded and clamped to 0..50000, with radius, width and height all in EMU (1 pt = 12700 EMU, the same pt the editor's canvas uses). A radius of 0 is a plain `rect`. The corner is computed by `roundRectGeometry` (`packages/server/src/pptx/geometry.ts`), the only place the writer makes one. It covers:
  - a `rect` shape with `radius` (spec/slides/shapes.md). The editor draws its SVG rect inset by half the stroke width, so the exported geometry is that inset box (box shrunk by `strokeWidth / 2` on each side) and N is taken from it; PowerPoint centres the line on the geometry as SVG does, so the stroke's outer edge lands on the slot box as in the editor. An `ellipse` is inset the same way;
  - a text, card or callout block with a block style `radius` (spec/slides/blocks.md), which used to export square: its text box is a `roundRect` on the block's box (CSS `border-radius` on a border-box frame).
  Code blocks stay pictures of the print page, their corners drawn in the picture. Text slots' box styles, tables, figures and decorations have no radius in folio and stay `rect`.
- A shape with `strokeWidth` 0 has no line in the pptx, as in the editor (`<a:ln w="0">` with a colour drew a hairline in PowerPoint and LibreOffice).
- A radius larger than half the short side is a full half-round end (N = 50000), as CSS `border-radius` draws a block. The editor's SVG rect clamps `rx` and `ry` separately, so a shape rect with such a radius shows elliptical corners in the editor; `roundRect` cannot draw those and the pptx shows the half-round end. This is the one known difference.

## Never

- A Download choice that writes to the workspace's `decks/` folder.
- A slide or slot silently omitted because its native PowerPoint representation is unavailable.
- PowerPoint text autofit or reducing a declared font size to avoid overflow.
- Blocks as native text boxes.
- A `roundRect` with an empty `avLst`: PowerPoint then uses its default 16667 (one sixth of the short side), wrong for nearly every folio radius.
- A rounded element exported square, or a corner computed in other units than the shape's extent.
- A custom geometry path to copy the editor's elliptical corners: the shape would lose PowerPoint's corner handle and stop being an editable rounded rectangle.

## Status

- Implemented and browser-checked (`e2e/pptx-export.mjs`). The editor and CLI use the same writer. A hooked text slot (title, note, caption) is read back through `innerHTML()` and converted to markup in Node (`htmlToMarkup`, unit-tested), never through a Playwright `evaluate` callback with an inner named helper: tsx transpiles with `keepNames`, and a callback's serialized source then calls an `__name` helper that does not exist in the page. The Download menu's `DropdownMenu.Root` needs `modal={false}`, as `RailMenu` already uses, or Radix's modal focus guard blocks pointer events on the rest of the page and the next click (e.g. clicking away to close the menu) hangs. LibreOffice and python-pptx are not installed here, so conversion was checked by hand: unzipped, `[Content_Types].xml`, `presentation.xml`'s slide list, every slide's rels and referenced media checked to resolve, and the exported runs read back to confirm `CO_{2}`-style markup became real subscript runs, not flattened text.
- Slide-specific decoration overrides are not yet baked into a separate PowerPoint layout. A layout's pack decorations are retained.
- Block-picture export has unit and XML checks; its browser e2e check is written but was not run in this sandbox.
- Rounded corners (2026-12-01): `adj` unit-tested for several radius and size cases (radius 0, beyond half the short side, a stroked shape's inset box, a card block); `e2e/pptx-export.mjs` checks a stroked rounded rect's inset box and `adj`; a LibreOffice 26.2 rendering of the export was compared by eye with `folio shot` of the same slide (rounded rects at radius 8, 30, 40 on a 60 pt high box, a 120 pt circle from radius 60, radius 0, a card block): corners match, and the export before this fix showed PowerPoint's default corner on every rect and a square card.

## Where it lives

`packages/server/src/pptx/` (shared OOXML writer; corner geometry in `geometry.ts`), `packages/server/src/pptx.ts` (rendering and route), `packages/server/src/deckexport.ts` (the folio deck archive and its route), `packages/cli/src/pptx.ts`, `packages/web/src/editor/ExportPdf.tsx`, `packages/web/src/api.ts`.

## Checks

PPTX unit and structural tests (including a draft shape left out of the slide XML while a final one is present); `packages/cli/test/deck-download.test.ts` (the folio deck route's zip writes nothing into the workspace and `folio deck import` accepts it); `e2e/pptx-export.mjs` (also clicks Folio deck and reads `deck.json`, the pack and the manifest from the download); `pnpm -s typecheck`, `pnpm test`, `pnpm build:web`, and `bash e2e/run-all.sh pptx-export export-pdf chrome-toggles`.
