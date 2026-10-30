# Slides: page numbers, placed by the pack

## Demand

- "add page number support to the deck, with template specific page number
  alignment setting support. in current deck's case, worth putting it bottom
  right" *(user, 2026-10-30)*. Reading: a page number is the deck's, but how
  it looks and where it sits is the pack's (template-specific), and the
  current deck's numbers belong bottom right.

## Behaviour

### The pack's setting

- A pack declares how page numbers look and where they sit in `pack.json`:

  ```json
  "pageNumbers": {
    "position": "bottom-right",
    "inset": [24, 14],
    "style": "footnote",
    "format": "{n}",
    "skip": ["title", "separator", "closing", "end", "blank"]
  }
  ```

  - `position` (required) is one of `bottom-right`, `bottom-left`,
    `top-right`, `top-left`, `bottom-centre`, `top-centre`.
  - `inset` (default `[24, 14]`) is `[x, y]` in pt: `x` from the slide's
    left or right edge, `y` from its top or bottom edge, chosen by the
    position's corner; for a centre the text is centred and `y` alone
    applies.
  - `style` (required) is the name of one of the pack's role styles; its
    font, size, weight, colour and line height draw the number. A name the
    pack does not have is refused at `pageNumbers.style`.
  - `format` (default `"{n}"`) is `"{n}"` for the number alone or
    `"{n} / {total}"` for the number and the count of shown slides.
  - `skip` (default `["title", "separator", "closing", "end", "blank"]`)
    names layouts that show no number. A name that is not a layout is
    refused at `pageNumbers.skip`.
  - A pack without `pageNumbers` is valid; its decks simply cannot show
    page numbers until the pack declares one.
- A **layout** may override the pack for its own page with a `pageNumber`
  field: `false` shows no number on that layout (a cover or a separator
  whose design puts something in the corner), or an object with any of
  `position`, `inset`, `style`, `format` laid over the pack's. A layout
  override wins over the deck's, the deck's over the pack's.

### The deck's switch

- `deck.json` turns numbers on or off and may move them:

  ```json
  "pageNumbers": true
  ```

  `false` (the default, so every existing deck is unchanged) or an object
  with any of `position`, `inset`, `style`, `format` overriding the pack's.
- CLI: `folio deck page-numbers <deck> on` shows them (at the pack's
  position), `folio deck page-numbers <deck> on --position bottom-left`
  moves them, `folio deck page-numbers <deck> off` removes the setting. A
  deck whose pack declares no `pageNumbers` is refused on `on`, naming what
  the pack must add. A bad position or an unknown style is refused naming
  the field and the fix.
- HTTP: `GET /<deck>/page-numbers` gives `{pageNumbers, revision}`; `POST`
  with `{"value": true|false|{...}}` and an optional `If-Match` answers
  like a deck write (409 on a stale revision, 422 naming a refusal).

### Numbering

- The number is the slide's position in the deck order, counted from 1:
  `1` for the first shown slide, and so on. Archived slides are not in the
  order and never count. A **skipped layout still counts**, so the number
  on a content slide matches what a printed deck shows, even with covers
  and separators between. The number updates when slides move.
- Rendered in the editor, the viewer, rail thumbnails, present mode,
  `folio shot`, `folio pdf` and the PPTX. In the PPTX the number is a real
  editable text box (the role style's text at the placement's box), never
  baked into a picture.
- The number is drawn with the resolved role style, its colour `ink` taken
  from the background variant it sits on. It is never selectable, editable
  or clickable in the editor.

### Packs shipped

- `nus-icl` and `lectern`: bottom-right, inset `[24, 14]`, style
  `footnote`, skipping `title`, `title-classic`, `separator`,
  `section-header`, `agenda`, `closing`, `end`, `blank`.
- `plain`: bottom-right, inset `[24, 14]`, style `caption`, skipping
  `title`, `section`.

### Agents

- `folio prompt` gains one block: the pack's `pageNumbers` setting (or that
  the pack declares none), that a deck shows them with `folio deck
  page-numbers <deck> on`, that `--position` moves them, and that a single
  layout may set `"pageNumber": false`.

## Never

- A number baked into a picture or drawn as a background: in the PPTX it is
  a text box, on the slide it is real text, so it stays editable and in the
  layer order.
- A number that counts archived slides, or a skipped layout that resets the
  count, or a number that does not move when slides move.
- A deck-wide change that edits the pack: `--position` writes `deck.json`,
  never the pack.
- A refusal that names only "invalid": every refusal names the field
  (`pageNumbers.style`, `pageNumbers.skip`, `pageNumbers.position`, ...)
  and the fix.
- Turning a number on for a pack that declares no `pageNumbers` (there is
  nothing to draw; the refusal says what the pack must add).
- A page number that steals a click or a selection in Edit, or that a slot
  measure could confuse with a text slot.

## Status

- The built-in packs `nus-icl`, `lectern` and `plain` declare `pageNumbers`.
- The user's workspace pack `deng-group` is left untouched; the exact JSON
  for it (bottom-right, small Manrope in the ink colour, skipping `title`,
  `separator`, `separator-blue`, `closing`, `closing-blue`, `end`, `blank`,
  `contents`) is applied by Claude, not by this change.

## Where it lives

`packages/core/src/pagenumbers.ts` (position, inset, format, skip schemas,
`pageNumbersFor` resolution, `pageNumberText`, `pageNumberPlacement`),
`pack.ts` (the pack and layout schemas and reference checks), `deck.ts`
(deck schema), `catalog.ts` (the prompt block);
`packages/server/src/deckstore.ts` (`writePageNumbers`),
`routes-pagenumbers.ts`, `server.ts` and `app.ts` (bootstrap and the order
event), `pptx/deck.ts` and `pptx.ts` (the text box);
`packages/cli/src/deckcmds.ts`, `deckexport.ts`, `commands.ts`;
`packages/web/src/slide/env.tsx` and `LayoutView.tsx` (the drawn number),
`editor/slideEnv.ts`, `deckState.ts`, `DeckEditor.tsx`, `boot.ts`,
`print/PrintView.tsx`, `present/Present.tsx`;
`templates/nus-icl/pack.json`, `templates/lectern/pack.json`,
`packages/server/packs/plain/pack.json`.

## Checks

`packages/core/test/pagenumbers.test.ts` (schema defaults and refusals,
resolution with deck and layout overrides, skip, number text and
placement); `packages/cli/test/` (the `on|off --position` write and its
refusals); `packages/server/test/` (the PPTX text box, real text not a
picture); `e2e/page-numbers.mjs` (on/off, a position override, a skipped
layout, and a number that follows a slide move).
