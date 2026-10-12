# Slides: per-slide overrides of the template

## Demand

- "Slide template can allow overwrite thus freeform as long as typescript
  accept it" *(user, 2026-10-13)*
- "top prioritiy is customized overwrite > slide's own style"
  *(user, 2026-10-13)*, said of backgrounds and read here for every value a
  template gives a slide.
- Reading, stated to the user: a slide may override anything its template
  defines for it, as long as the result is still a valid value of the same
  TypeScript type the template uses and passes the same schema. The slide's
  override wins over the layout's value.
- This supersedes two older lines: `packs.md`'s Never line against a
  per-slide box move, resize, font or size, and `tables.md`'s Never line
  against free-form per-slide table styling. The concern behind them, that
  per-slide changes recreate "many standards" (2026-10-09), is kept as a
  rule on how overrides look: explicit and visible, never silent.

## Behaviour

### The shape

- A slide's root props may carry `overrides`, beside `background`:

  ```json
  {"root": "s", "elements": {"s": {"type": "note-figure", "props": {
    "title": "Results", "note": "...",
    "overrides": {
      "background": "smoke",
      "slots": {
        "note": {"box": [25, 120, 420, 380], "lines": 18, "text": {"size": 16, "color": "#7a0019"}},
        "table:a": {"tableStyle": "minimal", "table": {"headerFill": "#003d7c", "rule": {"width": 1}}}
      }
    }
  }, "children": []}}}
  ```

- Its type is derived from the template's own types (core `overrides.ts`):
  - `slots.<name>`: `DeepPartial<Slot>`, every field a slot declares (`box`,
    `role`, `lines`, `enforce`, `hook`, `style`, `placeholder`, `tableStyle`,
    `below`, ...), plus `text`, a `Partial<TextStyle>` laid over the slot's
    role style (`font`, `size`, `weight`, `italic`, `lineHeight`, `align`,
    `transform`, `color`, `wrap`, `anchor`), and `table`, a
    `DeepPartial<TableStyle>` laid over the table's named style.
  - `background`: one of the theme's background names.
  - `decorations`: the layout's decorations list, whole.
- The zod schema is derived from the same zod schemas `pack.json` is
  validated with (defaults removed, every field optional, unknown keys
  refused), so what TypeScript accepts as an override and what the runtime
  accepts agree; a sibling change to the slot schema reaches overrides
  without code here.

### How it is applied

- Deep merge over the layout: objects merge key by key; arrays (`box`,
  `decorations`, a per-column `align`) and scalars replace; `null` replaces.
  The merged layout is parsed again by the pack's layout schema and checked
  by the pack's reference checks (backgrounds, table styles, `below` slots
  and cycles), so an override cannot make a layout the pack would refuse.
- Precedence: override > the slide's `background` prop > the layout. For a
  table: the override's `table` fields > the style named by the slide's
  value `tableStyle` > the slot's `tableStyle` (an override of `tableStyle`
  replaces the slot's).
- Everything downstream reads the merged layout (core `slideLayout`): the
  renderer, the live view's and the print page's measurement, the overflow
  warnings (line limits from the overridden box and size), `folio check`,
  `folio pdf`, flow (`below`), hooked figures (box size and hook), rail
  thumbnails, comment snapshots.

### Refusals

- An invalid override is refused naming its JSON path and what was expected:
  - `overrides.slots.note.box.2: Too small: expected number to be >0`;
  - `overrides.slots.notes: "notes" is not a slot of layout note-figure
    (slots: title, subtitle, note, ...)`;
  - `overrides.background: "navy" is not one of the theme's backgrounds
    (known: plain, smoke, khaki, black)`;
  - `overrides.slots.title.text: only a text slot takes text style fields`;
  - `overrides.slots.note.colour: unknown key; ...` for any key the type
    does not have.
- Writes through `folio override`, the HTTP overrides route and any
  `PATCH` that changes `overrides` are refused (422, CLI exit 2) when the
  result is invalid; nothing is written.
- A slide file edited by hand with an invalid override renders with its
  template (no part of the bad override is applied) and carries one
  `FOLIO-SPEC-001` per problem at `/elements/s/props/overrides/...`.

### Agents

- `folio override <deck>/<slide>` prints the slide's overrides, one
  `path = value` line each (`--json` for the object).
- `folio override <deck>/<slide> slots.note.box='[25,120,420,380]'
  background=smoke [--clear slots.note.text] [--clear-all]` sets and clears
  in one revision-checked write. A value is JSON; a value that is not JSON
  is a string. Paths are dotted, slot names keep their colon
  (`slots.table:a.table.headerFill=#003d7c`).
- HTTP: `GET /<deck>/slides/<id>/overrides` gives `{overrides, entries:
  [{path, value}], problems}`; `POST` with `{"set": {path: value},
  "clear": [path], "clearAll": bool}` and an optional `If-Match`.
- `folio_client`: `Slide.overrides`, `Slide.set_overrides({path: value})`,
  `Slide.clear_overrides([path] | None)`.
- `folio prompt` says overrides exist, their shape, that they win over the
  template, and asks agents to prefer the template unless a slide truly
  needs a change.

### Editor

- The Slide tab shows an **Overrides** section only when the slide has
  overrides: its header reads "N overrides"; under it one row per override
  path (mono, the value muted, truncated), each with a small "Reset to
  template" icon button (Lucide `RotateCcw`, tooltip "Reset to template"),
  and one "Reset all to template" text button. Resetting writes one patch.
- No drag-to-resize or other override UI on the slide for now.

## Never

- Silent overrides: an override that changes a slide without showing in the
  Slide tab, in `folio override` and in `folio show`.
- Overrides that bypass validation: a value TypeScript would refuse, an
  unknown key dropped quietly, a merged layout the pack would refuse.
- Concatenating arrays when merging (a box is replaced, never appended to).
- Applying the valid part of an invalid override set.
- A pack-wide or deck-wide override: overrides are per slide; a change for
  every slide belongs in the template.

## Status

- No on-slide editing of overrides (drag, resize, font controls).

## Where it lives

`packages/core/src/overrides.ts` (types, schema, merge, `slideLayout`,
problems, path edits), `theme.ts` (`textSlots` reads `text`), `tables.ts`
(`tableStyleOf` reads `table`), `catalog.ts` (prompt), `slidecheck.ts`;
`packages/server/src/routes-overrides.ts`, `checks.ts`;
`packages/cli/src/overridecmd.ts`; `packages/web/src/slide/LayoutView.tsx`,
`packages/web/src/editor/OverridesSection.tsx`;
`python/folio_client/client.py`.

## Checks

`packages/core/test/overrides.test.ts` (deep merge, arrays replace,
refusals by path, precedence over the layout background and the table
style, line limit and overflow from the overridden box, path edits);
`e2e/overrides.mjs` (a box override set through the API moves the slot in
the page, the overflow warning recomputes, "Reset to template" clears it, an
invalid override is refused by path).
