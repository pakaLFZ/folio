# Slides: shots, seeing the pages an agent made

## Demand

- "Try use folio with some freeform plots, eg u can try make a pitching ppt to
  prompt folio, one feature u want is to see screenshot of the pages u made.
  Test both templates and none template and try push the limit and interate.
  Make the testing and interation cheap tho" *(user, 2026-10-13)*
- An agent writing slides must be able to see the pages it made, cheaply,
  without printing a PDF and rasterising it. *(user, 2026-10-13, through the
  task brief)*

## Behaviour

- `folio shot <deck> [--slides s001,s003] [--out DIR] [--width PX] [--sheet]
  [--marks] [--wait S] [--json]` writes one PNG per slide, named
  `<slide-id>.png`, into DIR.
- The default DIR is `<deck>/.shots/`. When folio creates it, it writes a
  `.gitignore` holding `*` inside it, so the pictures are never committed in
  any repository a deck lives in; the folio repository also ignores `.shots/`.
  In the default folder an old `sheet.png` is removed on every run (it is
  drawn again only when `--sheet` is given), and when every slide is shot all
  the PNGs already there are removed first, so a deleted slide's picture never
  lingers. `--out DIR` is
  written as given and nothing in it is removed.
- The default width is **960 px** for the slide (half the 1920 px of a
  full-HD 16:9 slide, 540 px tall at 16:9): small enough to be cheap for a
  model to look at, large enough to read 12 pt text. `--width PX` sets it; the
  height follows the pack's canvas.
- The slides are drawn by the print page, the renderer and fonts `folio pdf`
  and `folio check` use, opened **once** for all requested slides; each slide
  is an element screenshot of that one page, scaled by the browser's device
  scale factor (layout and line breaks are those of the canvas at 1:1).
- Before shooting it waits for the deck's hook figures as `folio pdf` does (on
  the running server's queue when one runs, else drawing them itself), up to
  `--wait` seconds, **default 30**. Figures still drawing when the wait ends
  are shot from their last good version and listed. When the measurement
  causes a figure to be redrawn (a figure flowing `below` a text), the page is
  shot once more, as `folio pdf` prints once more.
- `--sheet` also writes `sheet.png` in DIR: every requested slide as a
  thumbnail 480 px wide, three columns, each labelled with its slide id, its
  layout name and its warning count (active warnings; red when above zero).
  One image shows the whole deck; it is what an agent looks at after each
  change. The sheet is an HTML grid of the slide PNGs, screenshot in the same
  browser.
- `--marks` draws a debug overlay on the shots (and so on the sheet): every
  slot's box outlined thinly in blue with its slot name; a slot with an active
  warning outlined in red with its slot name and the warning codes; codes of
  warnings on the slide but on no slot listed in red at the slide's top left.
- It prints the written paths (one per line, the sheet last), then the same
  open-comment table and warning report `folio check` prints, limited to the
  requested slides, and the line `shot N slides at W px in T s`. With `--json`
  it prints one JSON object instead: `shots` (slide, layout, path, warnings),
  `sheet` (path or null), `stale` (figures still drawing) and the fields of
  `folio check --json` (`version`, `summary`, `warnings`).
- It exits 0, or as the report flags (`--max-warnings`, `--fail-on new`) say.
- `folio prompt` tells agents, in one line, to look at their slides with
  `folio shot <deck> --sheet` after writing them.

## Never

- One page load per slide: a deck of ten would cost ten renders.
- `folio pdf` followed by a PDF rasteriser (pdftoppm): about 3 s for two
  slides, and a second program to install.
- A new image dependency (sharp, canvas) to composite the sheet: the browser
  already draws it.
- Shrinking anything in the slide to fit the picture: the page is laid out at
  1:1 and the whole picture is scaled.
- A warning from `shot` failing the command by default.

## Status

Built 2026-10-13.

## Where it lives

`packages/cli/src/shot.ts` (the command), `packages/cli/src/sheet.ts` (the
sheet's HTML and the marks overlay drawn in the page),
`packages/cli/src/figures.ts` (the figure wait shared with `folio pdf`),
`openPrintPage` in `packages/server/src/pdf.ts` (the device scale factor), the
prompt line in `packages/core/src/catalog.ts`.

## Checks

`e2e/shot.mjs` against its own copy of `decks/example`: one PNG per slide at
960 px wide and the canvas's height, under `<deck>/.shots/` with its
`.gitignore`; `--slides` and `--width` honoured; `--sheet` writes a sheet
three thumbnails wide at most; `--marks` changes the pictures and paints red
where the overflowing slot is; `--json` names every shot and the warnings of
`folio check --json`; the run's wall time is printed.
