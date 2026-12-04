# Slides: table slots and below flow

## Demand

- The table slot as proposed: a `table` role, rows from the slide or a
  `.table.json` file, the style in the pack's theme, height driven by rows, a
  real HTML table so PDF text is selectable, and slots that flow `below`
  another. "user said yes to the table slot as proposed"
  *(user, 2026-10-13, relayed)*
- "see if u can make table been able to change style since its template and
  custome tempaltes anyway" *(user, 2026-10-13, relayed)*: the theme holds
  named table styles; a layout's table slot names one; a slide may pick
  another named style of the same pack for one table. Read with the
  background rule: "top prioritiy is customized overwrite > slide's own style"
  *(user, 2026-10-13)*.
- Text never shrinks (see `overflow.md`).
- "should table be traced as well?" *(user, 2026-10-13)*, plan approved:
  tables are traced as figures are; how is in `spec/hooks/provenance.md`
  (Tables).
- "folio add a feature to edit table content and draggble table width for
  user." *(user, 2026-12-04)*. Read as two things (stated interpretations,
  2026-12-04):
  - **Edit table content**: in Edit mode the user clicks a cell and types
    in place, as in a text slot; header cells too. Only an inline table
    (`{columns, rows}`) whose slot names no table hook is typed into: a
    `.table.json` file or a hooked table is made by a script, so its
    cells are simply not editable (no mark, no notice). Rows and columns
    are not added or removed in the editor (not asked).
  - **Draggable table width**: the table's outer width already follows the
    slot box handles (`drawing.md`), so this is the **column widths**:
    every inner column border of a selected table is dragged, for every
    table kind (inline, file, hooked), since widths are layout, not
    content.

## Behaviour

### Table styles (pack)

- The pack's top-level `tables` maps a style name to a style (the pack has
  no `theme` key; theme fields sit at the top level):
  `{description?, font, size, lineHeight, align, header, headerWeight,
  headerFill, headerInk, fill?, ink?, bandFill?, cellPad: [t, r, b, l],
  rule: {color, width, outer, rows, columns}}`.
  - `font` null is the pack's first font. `align` is `left`, `center` or
    `right`, or an array with one per column (missing columns are left).
  - `header` true draws the `columns` as a header row in `headerWeight`,
    `headerFill`, `headerInk`. Body cells take `fill` (null: the slide's
    background shows) and `ink` (null: the background variant's ink);
    `bandFill`, when given, fills every other body row from the first.
  - `rule.outer` draws the border round the table, `rule.rows` a rule
    between rows (under the header too), `rule.columns` a rule between
    columns. Rules never add to the height.
- `nus-icl` v2 ships one style, `default`: PowerPoint Light Style 2 -
  Accent 1 with accent black (black header row in white bold, a 1 pt black
  outer border and a rule between body rows, no vertical rules, no fills;
  14 pt, line height 1.2, padding 3.6 / 7.2 pt, every column left). The
  checks add a second style, `minimal` (no fills, bold header, grey 0.5 pt
  rules between rows), to their own fixture pack to show a slide switching
  style. *(Before v2, nus-icl shipped Medium Style 2 - Accent 1 as `default`
  and `minimal` beside it.)*

### Table slots (layout and slide)

- A table slot is `{"role": "table", "box": [x, y, w, maxH], "tableStyle":
  "<name>"}`, named `table:<letter>` (`table:a`), like `fig:a`.
- The slide's value is `{"columns": [...], "rows": [[...], ...]}` with one
  string per cell (inline markup allowed: `**bold**`, `X_{sub}`, `X^{sup}`),
  or `{"src": "<subject>.table.json"}`, a deck-relative file of the same
  shape, resolved as figure paths are. Either may carry `"tableStyle":
  "<name>"`, another named style of the same pack; it wins over the slot's.
  A row with the wrong number of cells, a `src` not ending in `.table.json`,
  an unknown style name, or any other key (colours, fonts) is a spec warning
  (`FOLIO-SPEC-001`) naming it. A `src` file that is missing or not that
  shape is `FOLIO-TAB-001`. The file may also carry a `source` block saying
  what made it, and an edit of the file redraws the slide live
  (`provenance.md`). An inline table of numbers is the note `FOLIO-TAB-002`.
- The table is drawn at the box's x, y and width. Its height is the header
  row plus one row per body row, each row one line: row height = `size x
  lineHeight + cellPad top + bottom` (24 pt for nus-icl's `default`). The
  box height is a maximum only; the measured height and the warnings are in
  `overflow.md`.
- It renders as a real HTML `<table>` (`<th scope="col">` header, `<td>`
  body) in the page, so the PDF holds selectable text.
- In Edit mode an empty table slot shows a dashed one-row frame with its
  placeholder (default "Table"); a missing or bad file shows the problem
  there. ~~Tables are filled by agents (`folio_client` `Slide.set_table`), not
  typed in the editor.~~ *Superseded (user, 2026-12-04: "folio add a feature
  to edit table content and draggble table width for user."): an inline,
  unhooked table's cells are typed into in the editor ("Editing cells"
  below); agents still fill tables with `Slide.set_table` or `folio patch`.*
- Either form may carry `"widths": [f1, f2, ...]`: one fraction of the
  table's width per column, each above 0, summing to 1 (within 0.001), so
  resizing the box scales every column. Absent, the browser lays the
  columns out by their content, as before. With widths the table is drawn
  with `table-layout: fixed` and a `<colgroup>` of those percentages, in
  the editor, the rail, View, present mode and the print page (so the PDF),
  and the editable PowerPoint's `a:gridCol` widths are the same fractions of
  the box width (without widths they are the box width split evenly, as
  before). Widths of the wrong length, a fraction of 0 or less, or a sum
  away from 1 are `FOLIO-SPEC-001` naming the problem; for a `{src}` table
  the length is checked against the file's columns as `FOLIO-TAB-001`. A
  drawn table whose column count differs from its widths (a hook's output)
  falls back to the automatic layout. Wrapping cells are still measured in
  the rendered table, so the warnings follow the widths.

### Editing cells (Edit mode)

- An inline table whose slot names no hook takes typing in every cell,
  header cells included. A click in a cell puts the caret there and selects
  the table; the table then moves by its edge band, as a text box does
  (`drawing.md`), so a press inside reaches the cells. A file or hooked
  table keeps the press-anywhere move of a figure and no cell is editable.
- The cell's markup is the slot's: `**bold**`, `X_{sub}`, `X^{sup}`. Ctrl+B
  (I, U) and Ctrl+= / Ctrl+Shift+= work as in a text slot. Enter is refused
  (a cell is one line). Paste inserts plain text on one line.
- Tab moves to the next cell and Shift+Tab to the previous one, in reading
  order (header row first), with the cell's text selected, as PowerPoint
  does; at the last (first) cell the key does nothing. Escape reverts the
  cell and leaves it. Blur, Tab or Ctrl+S saves.
- A save is one JSON Patch op, `replace` of
  `/elements/<root>/props/<slot>/columns/<c>` or `.../rows/<r>/<c>`, against
  the revision the slide had when typing began, through the same write
  path, conflict handling and per-deck undo history as a text slot
  (`editing.md`, `undo.md`). If a worker changed the slide meanwhile but
  not that cell, the op is re-applied on the newer revision; if the cell
  changed too, the conflict card shows both values of the cell. An
  unchanged cell writes nothing.

### Column widths (Edit mode)

- With a table selected, every inner column border takes the pointer in a
  band 6 screen px wide centred on it, at any zoom, with the `ew-resize`
  cursor; nothing else is drawn on the border. During a drag a one-pixel
  guide line marks the border, the columns are redrawn on every frame (the
  border follows the pointer) and the two columns beside it trade width,
  so the table's total width never changes. Escape cancels the drag and
  writes nothing.
- A column never gets narrower than its left and right cell padding plus
  one em of the table's font size (28.4 pt for nus-icl's `default`:
  7.2 + 7.2 + 14 pt), or the table width over the column count when that is
  smaller.
- On release one JSON Patch op writes `widths` (four decimals, summing to
  1) into the slot's value, against the slide's revision; a table that had
  no widths starts from the widths it was drawn with. It is one entry of
  the per-deck undo history.
- `folio prompt` prints each table slot with its width, how many rows fit,
  its style and the other style names it may pick.

### Below flow (any slot)

- Any slot may declare `"below": {"slot": "<name>", "gap": <pt>}`. Its top
  becomes the named slot's rendered bottom plus the gap; its box's bottom
  edge stays where the layout put it, so the slot grows or shrinks.
- The rendered bottom is measured in the page, as overflow is: a table's
  bottom is its top plus its height; a text slot's is the bottom of its last
  line (its top when empty); a figure's is its box bottom. Chains (a below b
  below a table) are followed.
- A flowed text slot's line limit, when not declared, is the whole lines its
  laid-out height holds.
- Pack load refuses a `below` naming a slot not in the same layout, and any
  cycle: `layouts.L.slots.note.below.slot: "table:z" is not a slot of this
  layout (slots: ...)`; `... the slots table:a -> note -> table:a sit below
  each other in a cycle; one of them must keep its own top`.
- A flowed slot left with zero height or less is an overflow warning
  (`overflow.md`).

### Refusals at pack load

- A table slot without `tableStyle`, or with an unknown one, names the slot
  and the known styles: `layouts.L.slots.table:a.tableStyle: is missing; a
  table slot names one of the pack's table styles (known: default,
  minimal)`; a pack with no `tables` is told to add them.
- `tableStyle` on a slot that is not a table, and a table slot not named
  `table:<letter>`, are refused with the fix.

## Never

- One layout per row count.
- Scaling rows, or the font, to fit the box.
- ~~Free-form per-slide table styling (colours, fonts, padding on the slide):
  a slide only picks another named style the template defines.~~
  *Superseded (user, 2026-10-13: "Slide template can allow overwrite thus
  freeform as long as typescript accept it"): a slide's `overrides` may lay
  any table style field over the named style (`overrides.md`); the table
  value itself still takes only `tableStyle`, and every override is explicit
  and visible, never silent.*
- A second, pack-wide background fallback.
- A table drawn as a picture (text in the PDF must stay selectable).
- Typing into a `.table.json` table or a hooked table, or a notice saying
  why one cannot be typed into: a script makes those cells.
- Adding or removing rows or columns in the editor (not asked, 2026-12-04).
- A drawn grip, dot or bar on a column border: the border itself is the
  handle. A column drag that changes the table's total width: that is the
  box's side handle.

## Where it lives

`packages/core/src/pack.ts` (`tables`, `tableStyle`, `below`, refusals),
`tables.ts` (value schema, `tableStyleOf`, `tableHeight`),
`flow.ts` (`flowBoxes`), `overflow.ts` (`slideOverflowWarnings`),
`catalog.ts`; `tables.ts` also holds `widths` (`columnWidthsOf`,
`editableTable`, `tableCellPath`); `packages/web/src/slide/TableSlot.tsx`,
`TableCell.tsx` (typing in a cell, its keys), `LayoutView.tsx`;
`packages/web/src/editor/columnWidths.ts` (the width trade, the minimum),
`ColumnBorders.tsx` (the border drag in the shape layer), `slotBoxes.ts`
(an editable table moves by its edge), `deckState.ts` (`commitAt`: a cell
save, its conflict); `packages/server/src/checks.ts` (`FOLIO-TAB-001`);
`packages/server/src/pptx/deck.ts` (`a:gridCol` widths);
`python/folio_client/client.py` (`Slide.set_table`, `widths=`).

## Checks

`packages/core/test/tables.test.ts` (refusals, background precedence, table
height, rows that fit, per-column align, value checks, style override, flow
boxes, table and flow warnings, prompt lines); `e2e/tables.mjs` (row-driven
height, the note moving down one row when a row is added, the slide's
`tableStyle` override, `folio check` warning a too-tall table and a wrapping
cell, the PDF's table text); `e2e/table-edit.mjs` (typing into a body
and a header cell saves one replace op each, Tab moves on, Escape
reverts, a file table's cells are not editable, dragging a column border
moves it live, keeps the total width and writes `widths` once, Ctrl+Z
undoes it); `packages/web/test/columnWidths.test.ts` (the trade, the
minimum, rounding); `packages/core/test/tables.test.ts` (widths schema);
`packages/server/test/pptx.test.ts` (gridCol widths).
