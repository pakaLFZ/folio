# Slides: PDF

## Demand

- Output is **PDF only** for now; the existing PowerPoint pipeline stays as it
  is. *(user)*
- "add an export button which by default export to pdf with same filename at
  same folder with overwrite protection (e.g. use filename-[number].pdf). with
  toast of notification. add this button next to the circled position"
  *(user, 2026-10-12)*, the circle on the empty spot in the panel header just
  left of the inbox icon.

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
- Without `--out` the file is named after the deck's folder and written beside
  it: `decks/<name>/` becomes `decks/<name>.pdf`. If that file exists it is
  never overwritten: the first free one of `<name>-1.pdf`, `<name>-2.pdf`, ...
  is written instead. The free name is claimed by an exclusive create (`wx`),
  retried on the next number when it already exists, so two exports at once
  never write the same file. ~~Without a path the file is
  `decks/<deck>/<title>.pdf`.~~ *Superseded (user, 2026-10-12: "same filename
  at same folder with overwrite protection"); chosen for the CLI too, so the
  button and `folio pdf` agree. `--out FILE` still writes exactly that file.*

### Export button

- An icon button (lucide `FileDown`, the inbox button's size and hover, the
  shared tooltip "Export PDF") stands in the panel header immediately left of
  the inbox. It exports the open deck by `POST /<deck>/export-pdf` on the
  running server.
- The server does what `folio pdf` does, through the same function: it waits
  for the deck's hook figures on its own queue (up to 120 s), prints the print
  page with the same renderer, and writes the PDF by the rule above. It
  answers with the file name written, the number of active warnings and the
  number of figures still drawing.
- Feedback is a toast at the top of the scene (the editor's notice, placed
  as `spec/chrome/style.md` says,
  `aria-live="polite"`): "Exporting PDF…" while it runs, kept until the
  answer; then "Saved <name>.pdf" (with ", N warnings" and ", N figures still
  drawing" when there are any), gone after about 4 s; or "PDF export failed:
  <reason>".
- The button is disabled while its export runs.

## Never

- Overwriting an existing PDF when no `--out` was given. *(user, 2026-10-12)*
- Exporting without visible feedback. *(user, 2026-10-12)*
- A second copy of the print routine for the button: the CLI and the server
  route call one function in `packages/server/src/pdf.ts`.
- A second renderer for print (react-pdf, a template engine): line breaks would
  differ from the live view.

## Where it lives

`packages/server/src/pdf.ts` (printing, the free name, the route),
`packages/cli/src/pdf.ts`, `figures.ts` (the figure wait `folio shot` shares),
`headless.ts`, `packages/web/src/print/PrintView.tsx`,
the button in `packages/web/src/editor/ExportPdf.tsx`.

## Checks

`e2e/pdf-lines.mjs`: the PDF breaks the note on the same words as the live
view (18 lines compared); the MediaBox is 960 x 540.
`packages/server/test/pdf.test.ts`: the free name (`<name>.pdf`, then `-1`,
then `-2`; concurrent writers get distinct files; nothing is overwritten) and
the export route against a temporary deck with a fake printer.
`e2e/export-pdf.mjs`: the button, the toast text and its place (below the
top row, centred between the panes), the file beside the deck,
a second click writing `-1`.
