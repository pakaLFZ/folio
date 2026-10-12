# Slides: line limits and overflow

## Demand

- "Maybe allow me to edit if it's a text box, where the text box has automatic
  input restriction to avoid overflow." *(user)*
- Overflow is reported as **warnings only**, never a build failure. *(user)*
- **The font size is kept consistent.** Never shrink text to fit. Shrinking to
  a minimum size and then refusing input was rejected. *(user)*
- No overlap and no wrap: labels and captions are one line, limits are
  enforced, not eyeballed. *(user, 2026-10-02, from `conventions.md`)*

## Behaviour

- Every text slot has a line limit. The rendered page measures each slot (the
  laid-out text height divided by the role's line pitch, which is fixed; sub-
  and superscripts take no line height) and a one-line slot that does not wrap
  is also measured for width.
- More lines than the limit is `FOLIO-OVF-001`; a non-wrapping line wider than
  its box is `FOLIO-OVF-002`. The pack's character rules give `FOLIO-TXT-001`.
- In the editor the slot gets a danger outline and a counter such as
  `25/22 lines` (or `+125 pt`), at a fixed screen size whatever the zoom; the
  Slide tab lists every slot with `lines/limit`; the rail marks the slide.
- The same routine measures in the live view, in `folio check` (headless
  Chromium on the server, the print page) and in `folio pdf`, with the same
  webfonts, so all three break lines identically. The live view does not draw
  slides until the pack's fonts have loaded.
- The live view sends its measurement to the server, so `folio status` shows
  what the browser shows without rendering again.
- A slot marked `enforce: true` in the pack refuses a character that would add
  a line past the limit; every other slot accepts it and warns.
- `folio check` exits 0 with warnings; `--max-warnings N` and `--fail-on new`
  are the only ways to make it exit 1.

## Never

- Shrinking text, auto-fit, or a minimum font size.
- A build that fails on overflow by default.
- Thumbnails reporting measurements: a thumbnail of the saved text and the
  main view of the text being typed overwrote each other in a loop (React
  error 185). Only the main view and the print page measure.
- Measuring before the webfonts load.

## Status

- The comparison with PowerPoint's own line breaks was not made; the user
  said "dont care about ppt for now" (2026-10-12).

## Where it lives

`packages/web/src/slide/measure.ts`, `TextSlot.tsx`,
`packages/core/src/overflow.ts`, `slidecheck.ts`,
`packages/server/src/checks.ts`, `packages/cli/src/check.ts`.

## Checks

`e2e/overflow-typing.mjs` (typing past the note's limit: outline and
`27/22 lines`, font size unchanged), `e2e/pdf-lines.mjs`, unit tests for
`overflowWarnings`.
