# Live: presenter mode

## Demand

- "Add **presenter mode**: a separate route/window for showing a deck
  full-screen while the user presents." *(Claude, 2026-10-28, from the
  folio-w20 brief)*
- "**Own route/window**: e.g. `/<deck8>/present`, full-screen, one slide at a
  time (the editor stays untouched)." *(Claude, 2026-10-28)*
- "**Speaker notes from the slide's existing notes**: read the slide's note
  text (the `note`-role slot)." *(Claude, 2026-10-28)*
- "**Timer**: a presenter timer (start/pause/reset, elapsed time)."
  *(Claude, 2026-10-28)*
- "**Keyboard navigation**: left/right (and PageUp/PageDown) advance/retreat;
  a key to toggle notes; a key to show the current slide number/total."
  *(Claude, 2026-10-28)*
- "**No change to the Slide tab** ... The editor style (cavitas tokens,
  existing components) applies to any chrome you add." *(Claude, 2026-10-28)*

## Behaviour

- `GET /<deck8>/present` serves the deck bootstrap with `view: "present"`,
  the same manifest, pack and first slides as the editor page. It is its own
  window: the editor and its Slide tab are not changed, and the presenter
  never navigates in place to the editor.
- The presenter shows one slide at a time, fitted to the window (the same
  `SlideView` renderer, pack fonts, `deckFileUrl`/`staticFigure`/`hookResolver`
  figure resolution as the editor and the print page — no second renderer).
  The slide is drawn as a sheet on the almost-white page, the hairline edge
  and faint lift of the editor's scene.
- **Speaker notes** are read from the current slide's `note`-role text slots:
  for each text slot of the slide's layout whose role is `note`, the slide's
  `props[slotName]` (a string) is turned into plain text with the same
  `plainText` the rest of folio uses; markup and list markers are stripped, the
  text is left as the speaker wrote it. A slide with no note slot or no note
  text shows "No speaker notes". Notes are a toggleable panel over the slide,
  opened with the `n` key or the Notes button.
- **Timer**: one stopwatch for the talk. Start and pause are one button (the
  timer runs from 0:00, pauses where it is, and starts again from there);
  Reset puts it back to 0:00 and stops it. Elapsed time is shown as `m:ss`
  (or `h:mm:ss` past an hour) in mono tabular figures. The timer keeps
  running while slides change.
- **Keyboard**: `ArrowRight`, `ArrowDown`, `PageDown` and `Space` advance one
  slide (Space never scrolls); `ArrowLeft`, `ArrowUp` and `PageUp` retreat one
  slide; `Home` goes to the first slide, `End` to the last. `n` toggles the
  speaker-notes panel; `s` shows the slide counter ("3 / 12") for two seconds
  in the top-left; `Escape` closes the notes panel.
- The chrome is a slim bottom bar in the cavitas material (frosted glass,
  hairline, the radius tokens): the slide counter, Previous/Next buttons, the
  timer and its Start/Pause and Reset buttons, and the Notes toggle. It sits
  over the scene and never restyles the slide. Everything is reachable by
  pointer and keyboard, and labelled with `aria-label`s.

## Never

- A change to the editor's Slide tab (`SlideTab.tsx`).
- A second slide renderer: `SlideView`, `deckFileUrl`, `staticFigure` and
  `hookResolver` are the only way a slide is drawn.
- Reading speaker notes from anywhere but the slide's own `note`-role text
  slots, or inventing notes the slide does not have.
- The presenter navigating in place to the editor, the board, or any other
  page; it is a separate window.
- Chrome that restyles slide content, or that does not use the cavitas tokens
  in `packages/web/src/styles.css`.
- A page counter in the editor's chrome (the presenter's own counter is for
  the presenter only).

## Status

Built: the `/present` route, the presenter page and its notes, timer and
keyboard navigation. The e2e check is written (`e2e/present.mjs`) and runs in
the full suite; it is not run on the login node.

## Where it lives

`packages/server/src/server.ts` (the `/:deck/present` route),
`packages/web/src/boot.ts` (the `present` view),
`packages/web/src/App.tsx` (routes the view),
`packages/web/src/present/Present.tsx` (the page),
`packages/web/src/present/notes.ts` (speaker-note extraction).

## Checks

`e2e/present.mjs` opens `/<deck8>/present`, asserts the first slide renders,
the arrow keys advance and retreat, the notes toggle, and the timer runs.
`pnpm typecheck && pnpm test && pnpm build:web` must pass; unit tests cover
note extraction.
