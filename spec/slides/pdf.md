# Slides: PDF

## Demand

- Output is **PDF only** for now; the existing PowerPoint pipeline stays as it
  is. *(user)*

## Behaviour

- `folio pdf <deck> [--out FILE] [--wait S] [--slides s001,s002]` prints the
  print page (every slide at 1:1, one per page) with headless Chromium, the same
  renderer and webfonts as the live view, at the pack's canvas size (960 x 540
  pt for `nus-icl`).
- Before printing it waits, up to `--wait` seconds (default 120), for the
  deck's hook figures: on the running server's queue when a server runs, or by
  drawing them itself when none does. Figures still drawing when the wait ends
  are printed from their last good version and listed.
- It prints the open-comment table, the warnings (measured by the same page)
  and the output path, and exits 0 unless the report flags ask otherwise.
- Without a path the file is `decks/<deck>/<title>.pdf`.

## Never

- A second renderer for print (react-pdf, a template engine): line breaks would
  differ from the live view.

## Where it lives

`packages/cli/src/pdf.ts`, `headless.ts`, `packages/web/src/print/PrintView.tsx`.

## Checks

`e2e/pdf-lines.mjs`: the PDF breaks the note on the same words as the live
view (18 lines compared); the MediaBox is 960 x 540.
