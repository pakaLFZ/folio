# Slides: what the user may change in the browser

## Demand

- "When I am viewing it, can I also edit? What's the freedom for me to edit?"
  The scope proposed in PLAN section 6 was accepted as proposed.
  *(user, 2026-10-12)*
- Editing must be fast. *(user)*
- The Deck section of the Slide tab: "better design this, and make the
  different template cards of preview and click automatically like new
  (insert) button thus remove new button". *(user, 2026-10-12)*
- The Slots section of the Slide tab (rows such as "title 1/1, subtitle 0/1,
  note 1/22, fig:a empty"): "remove these". The slide id, layout and revision
  beside the "Slide" label ("s001 note-figure a96a02"): "get rid of this".
  *(user, 2026-10-12)*
- The Archive button under "This slide": "make archive an icon only with
  tooltips". *(user, 2026-10-12)*
- The "Slide" section with the background swatches (plain, smoke, khaki,
  black): "remove this as the background should be part of the deck
  template". *(user, 2026-10-12)*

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
- The Slide tab also offers: the figure in a figure
  slot (pressing the figure slot on the slide opens a Figure section listing
  the pictures already in the deck folder), Duplicate, Archive (the file
  moves to `slides/.archive/<date>/`; the view moves to the neighbour), and a
  new slide of any layout after this one. The rail reorders by dragging.
- **Background**: a slide's background comes from the deck's template (the
  pack), not from a control in the editor. The tab has no "Slide" section; it
  starts with "This slide" (after the Figure section when a figure slot is
  selected) and "Insert". A slide that already names a variant in its
  `background` prop keeps rendering with it, and an agent may still set the
  prop in the slide JSON (`folio patch`); see `packs.md`.
- **This slide**: Duplicate and Archive sit in one row under the title "This
  slide", because both act on the current slide. Duplicate keeps its icon and
  label and takes the row's width; Archive is a square icon-only button of the
  same height at the row's right end, with the tooltip "Archive this slide"
  and the accessible name "Archive". Archive is reversible, so it is quiet ink
  at rest; danger red appears only on hover or press. This supersedes the
  earlier two equal-width labelled buttons.
- **Insert after N** (N is the current slide's position): one card per layout
  in the deck's pack, two to a row at any panel width. A card is a small live
  preview of the layout, drawn by the renderer the rail uses at the pack's
  aspect ratio, with each text slot filled by its slot name and each figure
  slot drawn as a dashed box carrying its name; under it, the layout name in
  small mono type. When the layout has a usage note (`packs.md`), its "when"
  sentence sits under the name in 11 px faint sans, at most three lines, and
  the whole note ("When ...", "How ...") is the card's tooltip, opening to the
  left of the panel on hover or keyboard focus. A layout without a note shows
  the name alone. A card is a button named "Insert <layout> slide";
  pressing it (pointer or keyboard) inserts a new slide of that layout right
  after the current slide and selects it.
- The Slide tab lists no slots and prints no slide id, layout or revision. An
  overflowing slot reaches the user through its red outline on the slide, the
  danger dot on its rail thumbnail and the Warnings tab; agents read the id,
  layout and revision with `folio show`.

## Never

- Moving or resizing a box, or changing a font or size, on one slide.
- Saving against the revision the slide had at save time: a worker's edit that
  arrived during typing was silently overwritten that way.
- Rich paste: pasted HTML would bring formatting the markup cannot hold.
- Deleting a slide: archive only.
- A layout select plus a New button for inserting a slide: the layout is
  chosen by its picture, and the choice is the action.
- Archive as an equal-width labelled button beside Duplicate: the user asked
  for it icon-only with a tooltip.
- Archive painted danger red at rest: it is reversible, and red is spent on
  warnings about the slide.
- A per-slot line list in the panel (name, role, "1/22" counters): it
  repeated what the slide's outlines and the Warnings tab already say.
- A per-slide background picker in the panel: the background belongs to the
  deck's template.
- The slide id/layout/rev text in the panel: agents' bookkeeping, read with
  `folio show`, not the researcher's.

## Where it lives

`packages/web/src/slide/TextSlot.tsx`, `markupDom.ts`,
`packages/web/src/editor/deckState.ts` (`beginEdit`, `commit`, conflicts),
`SlideTab.tsx`, `LayoutCards.tsx`, `Rail.tsx`, `packages/core/src/markup.ts`, `patch.ts`,
`packages/server/src/deckstore.ts`.

## Checks

`e2e/editing.mjs` (bold and subscript saved as markup; conflict card; Keep
mine; another slot's change kept without a card), `e2e/slide-actions.mjs`
(duplicate, archive, no background picker in the panel; a layout card shows its
"when" sentence and its whole usage note as a tooltip; a layout card inserts one slide of its
layout at the current position + 1 and selects it; the Slide tab holds no
slot rows and no id or revision text).
