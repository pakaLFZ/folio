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
- The rail: "left column, add ctrl or shift + click multi select feature.
  better drag and drop position indication (use horizontal line as landing
  position)." *(user, 2026-10-12)*
- The "This slide" label, its Duplicate and Archive row, the "Insert" label
  and its "after 2" text, struck out in red: "remove these. add right click
  to left column for delete, copy, and copy paste should have key binds".
  *(user, 2026-10-12)*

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
  earlier two equal-width labelled buttons. *Superseded 2026-10-12: the
  section is gone from the panel; Duplicate and Delete (archive) live in the
  rail's right-click menu and key bindings, below.*
- **Insert after N** (N is the current slide's position): one card per layout
  in the deck's pack, two to a row at any panel width. A card is a small live
  preview of the layout, drawn by the renderer the rail uses at the pack's
  aspect ratio, with each text slot filled by its slot name and each figure
  slot drawn as a dashed box carrying its name; under it, the layout name in
  small mono type. A card is a button named "Insert <layout> slide";
  pressing it (pointer or keyboard) inserts a new slide of that layout right
  after the current slide and selects it.
- The Slide tab lists no slots and prints no slide id, layout or revision. An
  overflowing slot reaches the user through its red outline on the slide, the
  danger dot on its rail thumbnail and the Warnings tab; agents read the id,
  layout and revision with `folio show`.

### The rail: selection, dragging, the slide menu

- **Selecting.** A plain click selects one slide and makes it current.
  Ctrl+click (Cmd+click on macOS) adds or removes a slide without changing
  the current slide; the current slide is always part of the selection.
  Shift+click selects the range from the anchor (the last plain- or
  Ctrl-clicked slide) to the clicked one. With the rail focused,
  Shift+ArrowUp/Down extends the selection one slide at a time and Escape
  collapses it to the current slide; moving to another slide with the plain
  arrows collapses it too.
- **How it looks.** The current slide keeps its ash fill. When more than one
  slide is selected, every selected thumbnail also carries a 1 px ink ring,
  so the current slide reads as fill plus ring and the others as ring only.
- **Dragging.** Dragging any selected thumbnail moves the whole selection,
  in deck order, to the landing place; dragging an unselected one moves only
  it. While dragging, the dragged thumbnails dim in place and a horizontal
  insertion line, 2 px of ink across the thumbnail's width with short end
  caps, sits in the gap the pointer is nearest: above the first slide,
  between two, or after the last. A gap where the drop would change nothing
  shows no line. Nothing else is highlighted. A drag of one slide shows the
  browser's picture of that thumbnail; a drag of several shows a small
  lifted stack labelled "N slides". Near the rail's top and bottom edges the
  list scrolls.
- **One write per move.** The browser names the landing place by the slide
  the group lands in front of (`POST /<deck>/order {ids, before}`), not by a
  position. The server takes the deck lock that every writer (CLI workers
  included) takes, re-reads `deck.json`, moves the group and writes the order
  once. A slide a worker inserts meanwhile does not shift where the group
  lands; if the landing slide was archived meanwhile, the move is refused
  (409) and nothing is written.
- **The slide menu.** Right-click on a thumbnail opens a menu in the chrome's
  glass with 13 px rows; a right-click outside the selection first selects
  that slide alone, inside a multi-selection the menu acts on all of them and
  is headed "N slides". Each row shows its key binding at the right in mono:
  - **Copy** (Ctrl/Cmd+C): holds the slides' JSON in the page, and also puts
    it on the system clipboard;
  - **Paste** (Ctrl/Cmd+V): inserts the copied slides after the current
    slide as new slides with fresh ids, and selects them; a deck of another
    pack refuses with a notice;
  - **Duplicate** (Ctrl/Cmd+D): copy and paste in one step, right after the
    last selected slide;
  - **Delete** (Delete or Backspace): archives the slides. The word is the
    user's; the files move to `slides/.archive/<date>/`, which the row's
    tooltip says, and nothing is erased.
- The bindings act when focus is in the rail, or anywhere in the editor
  outside a text slot, an input or a menu; inside a text slot Ctrl+C and
  Ctrl+V keep their meaning for text. Paste and Duplicate are one request
  (`POST /<deck>/slides/paste`) and Delete is one request
  (`POST /<deck>/slides/archive`); each writes the order once under the deck
  lock.
- These are the editor's only way to duplicate or archive a slide: the panel
  has no "This slide" section.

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
- A drop target shown by highlighting a thumbnail: the landing place is the
  gap between thumbnails, shown by the insertion line.
- A multi-move sent as one request per slide: each would re-read and rewrite
  the order, racing workers in between.
- The "This slide" section in the panel, and its Duplicate and Archive
  buttons: they live in the rail's right-click menu and key bindings.
- The Insert heading (and its "after N") in the panel.

## Where it lives

`packages/web/src/slide/TextSlot.tsx`, `markupDom.ts`,
`packages/web/src/editor/deckState.ts` (`beginEdit`, `commit`, conflicts),
`SlideTab.tsx`, `LayoutCards.tsx`, `Rail.tsx`, `railSelection.ts`,
`RailDrop.tsx`, `RailMenu.tsx`, `slideCommands.ts`, `slideKeys.ts`,
`packages/core/src/markup.ts`, `patch.ts`, `deck.ts` (`moveSlides`,
`insertSlides`), `packages/server/src/deckstore.ts` (`moveSlides`,
`pasteSlides`, `archiveSlides`), `routes-deck.ts`.

## Checks

`e2e/editing.mjs` (bold and subscript saved as markup; conflict card; Keep
mine; another slot's change kept without a card), `e2e/slide-actions.mjs`
(duplicate from the rail menu, archive with Delete, no Duplicate or Archive
button and no background picker in the panel; a layout card inserts one slide of its
layout at the current position + 1 and selects it; the Slide tab holds no
slot rows and no id or revision text), `e2e/rail-select.mjs` (Ctrl, Shift,
Escape and Shift+Arrow selection; the 2 px insertion line at the gap with no
highlighted thumbnail; a dragged pair landing together; the menu's rows and
keys; Ctrl+D, Ctrl+C/V and Delete), `packages/core/test/deck.test.ts`,
`packages/web/test/railSelection.test.ts`.
