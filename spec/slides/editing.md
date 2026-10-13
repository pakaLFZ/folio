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
- The rail: "left column, add ctrl or shift + click multi select feature.
  better drag and drop position indication (use horizontal line as landing
  position)." *(user, 2026-10-12)*
- The "This slide" label, its Duplicate and Archive row, the "Insert" label
  and its "after 2" text, struck out in red: "remove these. add right click
  to left column for delete, copy, and copy paste should have key binds".
  *(user, 2026-10-12)*
- "add cut" *(user, 2026-10-12)*
- Of the rail: "add animation and get rid of the insertion horizontal line,
  so that animation is like top and bottom moves to creat espace for the
  slide, and for performance u can dont display side that is e.g. 3 slides
  aways from the hidden slide position" — "I mean left panel"
  *(user, 2026-10-13)*. This supersedes the horizontal insertion line asked
  for on 2026-10-12.
- "Enable shapes insertion like arrows and sqiare and circle"
  *(user, 2026-10-13)*. Read with the shape model (`shapes.md`, written
  beside this): the editor inserts and edits shapes; it is the one on-slide
  geometry control, and it touches shapes only.
- On a screenshot with blue circles around the top row's shape group and
  around the bottom toolbar's Rect and Arrow sketch tools: "for folio, there
  are top and bottom icon thing, consider when its in the shape tool, just
  show a consistently showing poper next to the tool icon, e..g on top, and
  show the option instead" *(user, 2026-10-13)*. Reading: two rows of
  look-alike rectangle and arrow icons confuse; one Shape tool joins the
  bottom row, and its options live in a popover that stays pinned above it,
  replacing the top-row group and the Slide tab's Shape section.
- On a screenshot with the bottom tool row circled in blue: "can u add
  textbox option for user into insert, which also has font size and type
  persistent popover if its selected. also add text background and border
  option" *(user, 2026-10-13)*, and "also color as well" *(user,
  2026-10-13)*. Reading: a Text box tool beside the Shape tool draws an added
  text slot; its popover, pinned like the Shape tool's, sets font size,
  font ("type"), text colour, and the box's background and border.
- "ask textbox drawing auto have align help" *(user, 2026-10-13)*. Reading:
  snapping with guides while drawing, moving and resizing text boxes and
  shapes alike.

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
  is the template manager (`packs.md`), starting one panel padding below the header
  row (after the Figure section when a figure slot is selected). *Superseded
  2026-10-13: it was the layout card grid alone.* A slide that already names a variant in its
  `background` prop keeps rendering with it, and an agent may still set the
  prop in the slide JSON (`folio patch`); see `packs.md`.
- **Layout cards**: one card per layout in the deck's pack, two to a row at
  any panel width, inside the template manager's Templates section (its
  collapsible header, `packs.md`, is the only heading above them). A card is a small live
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
- An empty figure slot in Edit is a faint dashed frame in
  the slide's ink with its placeholder centred in the pack's caption face,
  and under it the slot name and box size in small mono ("fig:a 290.9 x 239
  pt"); the size line is dropped in a slot under 40 pt tall. Pressing it
  selects the slot, which opens the Figure section of the Slide tab.
- **Where placeholders show**: Edit mode (with any tool; *superseded
  2026-10-12: not in Comment mode's text slots, as Comment mode merged into
  Edit*) and the rail thumbnails. A thumbnail
  shows them faintly (text and figure prompt, no size line), because a fresh
  slide is otherwise a blank white card and the rail is where the user tells
  slides apart. They never show in View mode, on the print page (PDF) or in comment screenshots, so the slide looks like
  its output.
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
  it. The rail behaves as a sortable list: the dragged thumbnails leave
  their places (they turn invisible and their slots close up), and the
  thumbnails above and below the pointer slide apart to open one gap the
  size of the dragged group (one slot per slide, so a multi-selection opens
  one gap of N slots). The gap follows the pointer slot by slot; the
  neighbours move by `transform` over 180 ms on `--ease` (an ease-out), so
  the list's layout and height never change. A drag of one slide shows the
  browser's picture of that thumbnail under the pointer; a drag of several
  shows a small lifted stack labelled "N slides". Near the rail's top and
  bottom edges the list scrolls. Leaving the list puts the gap back where
  the group came from.
  - **Drop** settles the group into the gap without a jump: the dragged
    thumbnails reappear in the gap at once, and the neighbours hold their
    places until the server's new order arrives, when the list re-renders
    in that order with no animation. A drop where the order would not change
    writes nothing, and the list animates back.
  - **Escape** (or a drop outside the list) cancels: everything animates back
    to its place.
  - With `prefers-reduced-motion` the gap opens and closes without
    transition.
  - There is no insertion line and no highlighted thumbnail: the gap is the
    landing place. *(superseded 2026-10-13: "While dragging, the dragged
    thumbnails dim in place and a horizontal insertion line, 2 px of ink
    across the thumbnail's width with short end caps, sits in the gap the
    pointer is nearest ... A gap where the drop would change nothing shows
    no line.")*
- **Drawing only what is near.** A thumbnail renders its slide only when it
  is within 3 slots of the rail's visible window (the slots on screen plus
  3 above and 3 below); every other thumbnail is a same-size empty paper
  card with its number, so the layout never changes. While dragging, a
  thumbnail renders its slide only if, in addition, it stands within 3
  slots of the gap; the rest show the empty card until the drag ends.
  (Reading of "dont display side that is e.g. 3 slides aways from the
  hidden slide position": "hidden slide position" is the gap where the
  dragged slides will land.)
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
  - **Cut** (Ctrl/Cmd+X): holds the slides' JSON in the page (same clipboard
    Copy uses) and also puts it on the system clipboard, then archives the
    slides in one request. Nothing is erased: the files move to
    `slides/.archive/<date>/`, same as Delete;
  - **Copy** (Ctrl/Cmd+C): holds the slides' JSON in the page, and also puts
    it on the system clipboard;
  - **Paste** (Ctrl/Cmd+V): inserts the copied slides after the current
    slide as new slides with fresh ids, and selects them; a deck of another
    pack refuses with a notice. This holds whether the clipboard came from
    Copy or Cut: pasting slides that were cut makes new slides, it does not
    restore the archived ones;
  - **Duplicate** (Ctrl/Cmd+D): copy and paste in one step, right after the
    last selected slide;
  - **Delete** (Delete or Backspace): archives the slides. The word is the
    user's; the files move to `slides/.archive/<date>/`, which the row's
    tooltip says, and nothing is erased.
- The bindings act when focus is in the rail, or anywhere in the editor
  outside a text slot, an input or a menu; inside a text slot Ctrl+C, Ctrl+X
  and Ctrl+V keep their meaning for text. Paste and Duplicate are one request
  (`POST /<deck>/slides/paste`), and Cut and Delete are each one request
  (`POST /<deck>/slides/archive`); each writes the order once under the deck
  lock.
- These are the editor's only way to duplicate or archive a slide: the panel
  has no "This slide" section.

### Shapes in the editor

- **What a shape is.** An added slot `shape:<x>` of role `shape` in the
  slide's overrides (`overrides.slots.shape:a = {"role": "shape", "box":
  [x, y, w, h]}`, pt on the canvas) and its content in the slide prop of the
  same name: `{"kind": "rect" | "ellipse" | "arrow" | "line", "fill",
  "stroke", "strokeWidth", "dash", "heads", "from", "to", "text"}`, with
  `from` and `to` in pt from the box's top-left corner. A circle is an
  ellipse in a square box. The model and the drawing are `shapes.md`'s.
- **The Shape tool** (superseding the top-row group, 2026-10-13). One tool
  in the bottom tool row, Lucide `Shapes`, after the comment tools and the
  eraser behind a divider; the top row holds only Edit and View again. The
  comment tools (Region, Pen, Rectangle, Arrow, Eraser) stay: they draw
  comment marks, the Shape tool draws slide content. Picking the Shape tool
  puts the comment tool back to Cursor (no comment tool shows chosen while
  it is on); picking Cursor or a comment tool drops it.
- **Its popover.** While the Shape tool is on, a popover in the toolbar's
  glass stays open, pinned one gutter above the tool's button: not on hover,
  and not closed by drawing. It holds the options: the kind (Rectangle,
  Ellipse, Arrow, Line, Lucide `Square`, `Circle`, `MoveRight`, `Minus`),
  the style, fill, stroke colour, stroke width, dash and heads described
  below. With nothing selected, it is headed "Next shape" and sets the shape
  the next drag draws (kept in the page, not written). While a shape is
  selected, the same popover shows over the Shape tool, headed "Shape a",
  edits that shape, and adds the text inside a rectangle or ellipse; picking
  another kind there changes the shape's kind and drops the fields the new
  kind does not take. The popover closes when another tool is picked, on V,
  or on Escape: the first Escape deselects the shape, the next drops the tool.
- **Keys.** S rectangle, O ellipse, L line, Shift+L arrow turn the Shape tool
  on with that kind; V drops it. They are live where the comment tool keys
  are (Edit, focus outside a text slot, an input, a menu or the popover).
  The comment tools keep R, B, A, P, E and V.
- Everything the Shape and Text box tools draw is a **draft** by default,
  the user's sketch of intent for an agent, with a Draft / Final toggle at
  the top of each popover (`drafts.md`).
- With the Shape tool on, a drag on the slide draws the shape; Shift keeps
  a rectangle or ellipse square (a circle) and snaps an arrow or line to 45
  degrees. Shift counts once the drag has begun: Shift held before the
  press is the pan mode (`spec/chrome/zoom.md`), so it still pans, as it
  does over a comment region. Release writes the slot and its content (the
  popover's options, kept to the fields the kind takes) in one write, under
  the next free name (`shape:a` ... `shape:z`, then `shape:aa`), selects the
  new shape and goes back to the Cursor, the popover now editing the new
  shape. A drag under 4 pt draws nothing. Escape cancels the drag.
- **Select and edit** (Cursor tool). Clicking a shape selects it: its box
  shows a 1 px ink outline with eight square handles (rectangle, ellipse), or
  a handle at each end (arrow, line). Dragging the shape moves it; a handle
  resizes (Shift keeps a rectangle or ellipse's proportions); an end handle
  moves that end (Shift snaps to 45 degrees). Delete or Backspace removes the
  shape: its override slot and its prop, in one write; the slide is not
  archived. Arrow keys nudge it 1 pt, Shift+arrow 10 pt, instead of moving
  between slides. Escape or a click on the empty slide deselects it.
- **The options**, in the popover: the style (one of the pack's shape
  styles, or the slot's), fill (rectangle and ellipse), stroke colour,
  stroke width (pt), dash (solid, dashed, dotted), heads for an arrow (none,
  end, start, both) and, for a selected rectangle or ellipse, its text. For
  a selected shape each change is one write. The Slide tab has no Shape
  section.
  - A colour is picked from swatches: None (no paint), `ink` (the slide
    background's ink), each of the pack's named `colors` (written by name, so
    the pack's palette stays the one source), and a well for any hex.
  - Only the fields the shape's kind takes are offered or written: no fill
    or text on an arrow or line, `radius` only on a rectangle, `heads` only
    on an arrow, `from`/`to` never on a rectangle or ellipse; the shape
    schema refuses the rest (`shapes.md`).
- **Writes.** Every edit is one PATCH carrying the overrides and the shape's
  prop together, against the revision the slide has. Edits are sent one at a
  time, each built from the slide as the last one left it. If a worker moved
  the slide meanwhile and the shape is as the user last saw it, the edit is
  rebuilt on the newer revision and sent again; if the shape itself changed,
  the newer version is kept and a notice says the edit was not saved.
- **Zoom.** Pointer positions are read through the slide canvas's own
  transform, so drawing, moving and resizing land on the same pt at any zoom
  and pan (`spec/chrome/zoom.md`).

### Text boxes in the editor

- **What a text box is.** An added text slot `text:<x>` of role `body`
  (the pack's first text role when it has no `body`) in the slide's
  overrides, with its box, optionally its `text` style fields (size, font,
  weight, italic, colour, alignment) and its box style: `fill`, `border`
  and `padding` (`overrides.md`). Its words are the slide prop of the same name, exactly as
  for any text slot: typed in place, measured, warned about when they
  overflow, drawn the same in the PDF and in shots.
- **The Text tool.** Lucide `Type`, in the bottom tool row right after the
  Shape tool; key T (free: the comment tools keep R, B, A, P, E and V, shapes
  S, O, L). It is one tool among the Cursor, the comment tools and the Shape
  tool: picking any of them drops the others.
- With the Text tool on, a drag on the slide draws the box (Shift after the
  press keeps it square, as for shapes; under 4 pt draws nothing). Release
  writes the added slot in one write under the next free name (`text:a` ...
  `text:z`, then `text:aa`), with the popover's options, goes back to the
  Cursor, selects the box and puts the caret in it, so typing starts at once.
  The empty box shows its role's placeholder like any empty text slot.
- **Its popover.** While the Text tool is on, or a text box is selected, a
  popover stays pinned above the Text tool, in the same material as the
  Shape tool's: font size (pt), font (the families the pack ships in `fonts`
  and those its roles name; folio draws only fonts a pack carries; "Role
  font" leaves the role's), bold and italic, text colour (`ink`, the pack's
  named colours, any hex; "Role" leaves the role's), alignment (left,
  centre, right, justify), background (None, `ink`, pack colours, hex),
  border: colour (None removes it), width (pt) and dash, and padding (pt);
  setting a background or border on a box without padding gives it 4 pt. With nothing
  selected it is headed "Next text box" and sets the next box drawn (kept
  in the page); with a box selected it is headed "Text box a" and each change
  is one write of the box's overrides.
- **Typing versus selecting.** A click inside the box puts the caret there:
  the box is typed into in place and is also the selected box, so its
  popover and its frame with handles show. The box is moved by dragging its
  edge (a band about 6 px wide straddling the box outline, with the move
  cursor) and resized by its eight handles; neither starts typing. Escape
  while typing leaves the text (as for every slot: it reverts what was not
  saved) and keeps the box selected; then Delete or Backspace removes the box
  (its override slot and its prop, in one write), arrow keys nudge it 1 pt
  (Shift: 10 pt), and a second Escape deselects it. Delete, Backspace and the
  arrows inside the text keep their meaning for text.
- A text box is never moved, resized or removed while its caret is in it by
  a key: only by its edge, its handles or the keys after Escape.

### Alignment help

- While a shape or text box is drawn, moved or resized, or an arrow's or
  line's end is dragged, its edges and centre snap to the targets on the
  slide: every other slot's left, centre and right (and top, middle,
  bottom), template slots and added ones alike, and the slide's edges and
  centre lines. The pack declares no page margins, so the template's own
  slot edges stand for them.
- A drawn box snaps its two corners; a moved box whichever of its edges or
  centre comes nearest, per axis; a resize handle along its own axes only (a
  side handle along one); an end point both ways. Shift's square and 45
  degrees win over snapping for an arrow or line end.
- An edge snaps within 4 screen px, so the pull is the same at every zoom.
- What it snapped to shows as thin guide lines across the slide in one
  accent colour (`#0a84ff`, apart from the slide's own colours and from the
  red of warnings), only while the drag lasts.
- Holding Alt during the drag turns snapping off (Ctrl/Cmd are taken by the
  rail's selection and zoom, Shift by squares and 45 degrees).
- No equal-gap hints for now.

## Never

- ~~Moving or resizing a box, or changing a font or size, on one slide.~~
  *Superseded (user, 2026-10-13, `overrides.md`): a slide may carry
  overrides, set and reset through `folio override` (CLI/HTTP; no browser
  Overrides section, `overrides.md`), but has no drag-to-resize or font
  controls yet. Shapes (2026-10-13) are the exception: they are drawn, moved
  and resized on the slide.*
- Saving against the revision the slide had at save time: a worker's edit that
  arrived during typing was silently overwritten that way.
- Rich paste: pasted HTML would bring formatting the markup cannot hold.
- Deleting a slide: archive only.
- A layout select plus a New button for inserting a slide: the layout is
  chosen by its picture, and the choice is the action.
- The "This slide" section, or Duplicate and Archive buttons, in the panel:
  these act on a slide and live on the rail's right-click menu and keys.
- An "Insert" heading, or "after N", above the layout cards. *(The template
  manager's "Templates" header, 2026-10-13, is a collapsible section header,
  not an Insert label.)*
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
- A drop target shown by highlighting a thumbnail: the landing place is the
  gap between thumbnails.
- A horizontal insertion line (2 px of ink with end caps) marking the gap,
  with the dragged thumbnails dimmed in place and their neighbours still:
  replaced by the opening gap. *(user, 2026-10-13)*
- Every thumbnail in a long deck drawing its slide at once, or during a
  drag: only those near the window, and the gap, render.
- A multi-move sent as one request per slide: each would re-read and rewrite
  the order, racing workers in between.
- The "This slide" section in the panel, and its Duplicate and Archive
  buttons: they live in the rail's right-click menu and key bindings.
- Shape tools inside the comment toolbar, or sharing its keys: a shape is
  slide content, a sketch is a comment mark.
- An Insert shape group of four kind buttons in the top row beside Edit and
  View, and a Shape section in the Slide tab (2026-10-13, replaced the same
  day by the Shape tool and its popover): two rows of look-alike rectangle
  and arrow icons, and options far from the tool.
- A shape options popover that opens on hover or closes when a shape is
  drawn.
- Snapping that cannot be turned off, or guides that stay after the drag.
- A text box that changes its font size to fit: like every slot, the size
  is the one set, and overflow is reported, not hidden.
- A Text tool whose box takes a press inside the text for moving: the
  inside of a text box is for typing; moving is by its edge.
- A shape written in two requests (override, then prop): a failure between
  them would leave an empty slot or an unknown prop.
- The Insert heading (and its "after N") in the panel.

## Where it lives

`packages/web/src/slide/TextSlot.tsx`, `FigureSlot.tsx`, `styles.css`
(`.folio-text[data-placeholder]`), `markupDom.ts`,
`packages/web/src/editor/deckState.ts` (`beginEdit`, `commit`, conflicts),
`SlideTab.tsx`, `LayoutCards.tsx`, `Rail.tsx`, `railSelection.ts`,
`RailDrop.tsx`, `railGap.ts` (the slots during a drag), `.rail-thumb` in
`styles.css`, `RailMenu.tsx`, `slideCommands.ts`, `slideKeys.ts`,
`ShapeTools.tsx` (the tool, popover and keys), `ShapeOptions.tsx`, `ShapeColors.tsx`, `ShapeLayer.tsx`,
`shapeMarks.tsx`, `shapeDrag.ts`, `snap.ts` (alignment help), `TextTools.tsx`, `TextOptions.tsx`,
`textBoxModel.ts`, `packages/core/src/textedit.ts`, `boxstyle.ts`, `packages/web/src/slide/BoxBackdrop.tsx`,
`packages/web/src/comments/CommentToolbar.tsx` (carries the tool), `shapeModel.ts`,
`shapeWrites.ts`, `packages/core/src/markup.ts`, `patch.ts`, `deck.ts` (`moveSlides`,
`insertSlides`), `packages/server/src/deckstore.ts` (`moveSlides`,
`pasteSlides`, `archiveSlides`), `routes-deck.ts`.

## Checks

`e2e/editing.mjs` (bold and subscript saved as markup; conflict card; Keep
mine; another slot's change kept without a card), `e2e/slide-actions.mjs`
(duplicate from the rail menu, archive with Delete; no "This slide" section,
Insert heading, Duplicate or Archive button, or background picker in the panel; a
layout card shows only its layout name and no tooltip; a layout card inserts one slide of its
layout at the current position + 1 and selects it; the Slide tab holds no
slot rows and no id or revision text), `e2e/placeholders.mjs` (a new
three-figures slide shows faint placeholders in the slot's font and a figure
prompt with its size; typing hides and emptying restores one; nothing is
saved or marked overflowing; none in View or on the print page; the rail
thumbnail shows them), `e2e/rail-select.mjs` (Ctrl, Shift,
Escape and Shift+Arrow selection; during a drag of a pair, no insertion
line element, the pair invisible in the gap, the neighbours translated by
whole slots, no highlighted thumbnail; a dragged pair landing together with
every thumbnail back in its own slot; in a nine-slide deck, thumbnails more
than 3 slots from the gap empty during a drag and drawn again after it; the menu's rows and
keys; Ctrl+X, Ctrl+D, Ctrl+C/V and Delete), `packages/core/test/deck.test.ts`,
`packages/web/test/railSelection.test.ts`, `packages/web/test/railGap.test.ts`,
`packages/web/test/snap.test.ts` (targets, point, move and handle
snapping, Alt), `packages/web/test/textBoxModel.test.ts` (insert, look
writes, padding with a frame, fonts), `packages/core/test/textbox.test.ts`
(box style accepted and refused by path, line limit from the padded box,
`folio text add`), `e2e/textbox.mjs` (a text box drawn with the Text tool
snaps to another slot's left edge, takes typing, its popover sets size,
font, colour, background and border into the slide file; Delete after
Escape removes it), `packages/web/test/shapeModel.test.ts` (drawn boxes with and without
Shift, next free name, one-write insert and delete ops, move, resize and end
drags), `e2e/shape-editor.mjs` (a rectangle, a Shift circle and an arrow
drawn; one moved; one deleted; the slide file holds exactly what was drawn).
