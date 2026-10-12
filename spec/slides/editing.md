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
- The "This slide" label with Duplicate and Archive, the "Insert" label with
  "after 3", and the grey usage sentence under each layout card: "remove these
  we dont need to show details here (as well as the hover of explaination),
  and previously I told u to remove the things on top". *(user, 2026-10-12)*
- "empty template should have sample text, like ppt" *(user, 2026-10-12)*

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
  the pictures already in the deck folder), and a new slide of any layout
  after this one. Duplicate, copy, paste and archive (the file moves to
  `slides/.archive/<date>/`) live on the rail's right-click menu and keys,
  not in the panel. The rail reorders by dragging.
- **Background**: a slide's background comes from the deck's template (the
  pack), not from a control in the editor. The tab has no "Slide" section; it
  is the layout card grid alone, starting one panel padding below the header
  row (after the Figure section when a figure slot is selected). A slide that already names a variant in its
  `background` prop keeps rendering with it, and an agent may still set the
  prop in the slide JSON (`folio patch`); see `packs.md`.
- **Layout cards**: one card per layout in the deck's pack, two to a row at
  any panel width, with no heading above them. A card is a small live
  preview of the layout, drawn by the renderer the rail uses at the pack's
  aspect ratio, with each text slot filled by its slot name and each figure
  slot drawn as a dashed box carrying its name; under it, the layout name in
  small mono type, and nothing else: no usage sentence and no tooltip. A
  card is a button named "Insert <layout> slide"; pressing it (pointer or
  keyboard) inserts a new slide of that layout right after the current slide
  and selects it.
- **Placeholders**, as in PowerPoint. In Edit mode an empty text slot shows
  its placeholder (the slot's `placeholder` in the pack, else the default of
  its role; see `packs.md`) in the slot's own font, size, case, alignment and
  anchor, at 40% of the slide's ink, so it previews the real look. Clicking
  the slot, on the text line or anywhere in its box, puts the caret at the
  start. The first keystroke hides it; emptying the slot brings it back. It is
  drawn by the stylesheet from an attribute, never typed into the slot, so it
  is never saved into the slide JSON, never measured for overflow and never
  sent to the server.
- An empty figure slot in Edit and Comment mode is a faint dashed frame in
  the slide's ink with its placeholder centred in the pack's caption face,
  and under it the slot name and box size in small mono ("fig:a 290.9 x 239
  pt"); the size line is dropped in a slot under 40 pt tall. Pressing it
  selects the slot, which opens the Figure section of the Slide tab.
- **Where placeholders show**: Edit mode and the rail thumbnails. A thumbnail
  shows them faintly (text and figure prompt, no size line), because a fresh
  slide is otherwise a blank white card and the rail is where the user tells
  slides apart. They never show in View mode, in Comment mode's text slots,
  on the print page (PDF) or in comment screenshots, so the slide looks like
  its output.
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
- The "This slide" section, or Duplicate and Archive buttons, in the panel:
  these act on a slide and live on the rail's right-click menu and keys.
- An "Insert" heading, or "after N", above the layout cards: the cards are
  the whole tab and need no title.
- A layout's usage note on its card, as a sentence under the name or as a
  hover tooltip: the panel shows no details; usage notes are for agents
  (`folio prompt`).
- A per-slot line list in the panel (name, role, "1/22" counters): it
  repeated what the slide's outlines and the Warnings tab already say.
- A per-slide background picker in the panel: the background belongs to the
  deck's template.
- The slide id/layout/rev text in the panel: agents' bookkeeping, read with
  `folio show`, not the researcher's.
- Placeholder text saved into the slide: it is a hint, not content, and an
  agent or the PDF would take it for the slide's words.
- Placeholders in View mode or the PDF: the slide must look like its output.

## Where it lives

`packages/web/src/slide/TextSlot.tsx`, `FigureSlot.tsx`, `styles.css`
(`.folio-text[data-placeholder]`), `markupDom.ts`,
`packages/web/src/editor/deckState.ts` (`beginEdit`, `commit`, conflicts),
`SlideTab.tsx`, `LayoutCards.tsx`, `Rail.tsx`, `packages/core/src/markup.ts`, `patch.ts`,
`packages/server/src/deckstore.ts`.

## Checks

`e2e/editing.mjs` (bold and subscript saved as markup; conflict card; Keep
mine; another slot's change kept without a card), `e2e/slide-actions.mjs`
(duplicate and archive through the API; no "This slide" section, Insert
heading, Duplicate or Archive button, or background picker in the panel; a
layout card shows only its layout name and no tooltip; a layout card inserts one slide of its
layout at the current position + 1 and selects it; the Slide tab holds no
slot rows and no id or revision text), `e2e/placeholders.mjs` (a new
three-figures slide shows faint placeholders in the slot's font and a figure
prompt with its size; typing hides and emptying restores one; nothing is
saved or marked overflowing; none in View or on the print page; the rail
thumbnail shows them).
