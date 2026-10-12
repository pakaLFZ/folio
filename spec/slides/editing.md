# Slides: what the user may change in the browser

## Demand

- "When I am viewing it, can I also edit? What's the freedom for me to edit?"
  The scope proposed in PLAN section 6 was accepted as proposed.
  *(user, 2026-10-12)*
- Editing must be fast. *(user)*

## Behaviour

- **Edit mode** (top row: Edit, Comment, View): every text slot takes typing in
  place. Ctrl+B bolds; Ctrl+= and Ctrl+Shift+= toggle subscript and
  superscript, and a second press steps the caret out of the script. Enter is
  refused in a one-line slot. Escape reverts. Paste inserts plain text.
- A slot is saved on blur or Ctrl+S as one small JSON Patch, against the
  revision the slide had **when typing began**.
- The markup is minimal: `**bold**`, `X_{sub}`, `X^{sup}`; nothing else is
  formatting.
- If a worker changed the slide while the user typed:
  - a different slot: the user's edit is re-applied on the newer revision
    without asking;
  - the same slot: the Slide tab shows both versions, "Yours" and "Now on
    disk", with Keep mine and Keep theirs.
- Edits to other slides arrive live without interrupting typing.
- The Slide tab also offers: the background variant, the figure in a figure
  slot (a picture already in the deck folder), Duplicate, Archive (the file
  moves to `slides/.archive/<date>/`; the view moves to the neighbour), and a
  new slide of any layout after this one. The rail reorders by dragging.

## Never

- Moving or resizing a box, or changing a font or size, on one slide.
- Saving against the revision the slide had at save time: a worker's edit that
  arrived during typing was silently overwritten that way.
- Rich paste: pasted HTML would bring formatting the markup cannot hold.
- Deleting a slide: archive only.

## Where it lives

`packages/web/src/slide/TextSlot.tsx`, `markupDom.ts`,
`packages/web/src/editor/deckState.ts` (`beginEdit`, `commit`, conflicts),
`SlideTab.tsx`, `Rail.tsx`, `packages/core/src/markup.ts`, `patch.ts`,
`packages/server/src/deckstore.ts`.

## Checks

`e2e/editing.mjs` (bold and subscript saved as markup; conflict card; Keep
mine; another slot's change kept without a card), `e2e/slide-actions.mjs`
(duplicate, background, archive).
