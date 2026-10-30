# Slides: links inside a deck

## Demand

- "update folio, so that it can create in deck hyper link, e.g. go to which
  page. with context templates" *(user, 2026-10-30)*

A piece of slide text, or a figure, shape or text box, can link to another
slide of the same deck, and to an outside URL. Clicking it in the viewer and
in present mode goes to that slide (or opens the URL in a new tab); the link
survives PDF export (an internal PDF link to that page) and PPTX export (a
slide-jump hyperlink).

## Behaviour

### What a link is

- A link names its target by **slide id** (`s012`), never by position, so
  reordering the deck keeps it pointing at the same slide. A link target is a
  string: `#s012` for a slide of the same deck, or a URL starting with
  `http://` or `https://`. A target in any other shape is not a link: the
  viewer draws it inert and `folio check` does not chase it.
- Two places hold a link:
  - **Inline**, in a text slot's markup: `[text](#s012)` for a slide and
    `[text](https://...)` for a URL. The link text keeps its own formatting
    (`**bold**`, `_{sub}`, `^{sup}`, math); a link's text may not itself hold
    a styled span or another link (no `[` or `]` inside it). A literal `[`
    that does not start a `[...](...)` stays plain text.
  - **A whole slot**, in the slot's override: `overrides.slots.<name>.link =
    "#s012"` or a URL. The slide's `link` is a slot field like `box` and
    `lines`, so it travels through the pack's own schema, the editor shows it
    in `folio override`, and it is validated and merged by the same path as
    every other override. We chose the slot override over the slot's content
    because a slot's content is already a typed value (a string, a hook call,
    a table), while `link` is a property of the slot's *definition*, exactly
    what overrides carry. A whole-slot link makes the whole box clickable:
    text, a figure, a shape or a text box.
- A link to a slide that does not exist (deleted or archived) is a
  `folio check` finding, FOLIO-LNK-001, naming the slot and the missing id
  (`Slot {slot} links to slide {target}, which is not in the deck.`). The
  viewer draws such a link inert, never as a broken jump.

### CLI

- `folio link <deck>/<slide> <slot> --to sNNN|URL` sets the slot's whole-slot
  link in one write, the same revision-checked override write `folio override`
  uses. `--to sNNN` and `--to #sNNN` both store `#sNNN`; a URL is stored as
  given. `--clear` removes the link. Without `--to` or `--clear` it prints the
  slot's current link target.
- A refusal names what was missing and the command that fixes it: a slot not
  in the slide's layout names the layout's slots and `folio layouts <deck>`;
  a `--to` that is neither a slide id nor a URL names the two shapes it takes;
  a missing slide or slot names `folio slide list <deck>` or
  `folio layouts <deck>`.
- `folio slide list <deck>` shows each slide's links; `folio show` and
  `folio override` show a slot's `link` value as an override path.
- Inline links are written with `folio patch` like any text, exactly as the
  markup line in `folio prompt` says.

### Viewer / editor

- Linked text is drawn as a link in the pack's style: the link colour is the
  pack's first accent colour (the accent the pack theme declares), or the ink
  when the pack declares none, with an underline. A whole-slot link colours
  the box's whole content the same way.
- In Edit mode a click selects as now; Ctrl/Cmd-click (or the present view)
  follows: a slide link goes to that slide, a URL opens in a new tab. In View
  and present mode a plain click follows. In thumbnails a link is drawn but
  inert.
- A small "go to" control in the text popover inserts or edits a link on the
  selected range, choosing the slide from a list of the deck's slide titles;
  it also clears the link. No other new UI is added to the Slide tab.
- In present mode a click on a slide link jumps to that slide; a click on a
  URL opens it in a new tab.

### Exports

- **PDF** (`folio pdf` and the export button): the print page gives every
  slide an anchor `id="slide-<id>"`; an internal link is an
  `<a href="#slide-<id>">`, which Chromium's print turns into an internal PDF
  link to that page. A URL link is an ordinary `<a href>`, which the PDF keeps
  clickable. A dangling link is drawn inert, so the PDF has no broken jump.
- **PPTX** (`folio pptx` and the Download menu): a link on a run is a
  DrawingML hyperlink `<a:hlinkClick r:id="..."/>` with a slide relationship
  to the target slide (internal) or an external URL relationship. A
  whole-slot link on a figure or shape uses the same mechanism (a picture or
  a shape with a hyperlink); on text it is applied to the runs. A link whose
  target slide is missing is left out and named in the export report.

### Context templates

- `folio prompt <deck>` gains a short Links section: the two syntaxes
  (`[text](#s012)` and `[text](https://...)`), the CLI command
  `folio link <deck>/<slide> <slot> --to sNNN|URL`, and that targets are slide
  ids (`#sNNN`), never positions. It sits with the other agent instructions.
- The built-in packs' example/template decks show one slide link: a contents
  slide whose entries link to their sections. The vocabulary and prompt text
  are added the same way existing features are documented there.

## Never

- A link that names a slide by position (a number) instead of its id.
- A broken jump: a link to a slide that does not exist is drawn inert and
  reported as a check finding, never followed to nowhere.
- A whole-slot link stored in the slot's content value: content stays a
  string, a hook call or a table; the link lives in the slot override.
- Link UI added to the Slide tab beyond the popover's "go to" control.
- A second syntax for inline links: `[text](target)` is the one form, target
  `#sNNN` or a URL.
- A link target whose slide id is not `s` + digits, or whose URL scheme is not
  `http`/`https`, being treated as a link.
- Losing an inline link when a text slot is edited or a figure re-rendered:
  links round-trip through parse and serialize.

## Where it lives

`packages/core/src/links.ts` (target parsing, normalization), `markup.ts`
(`Run.link`, parse and serialize), `pack.ts` (the `link` slot field),
`slidecheck.ts` (FOLIO-LNK-001), `warnings.ts` (the code), `catalog.ts` (the
prompt section); `packages/cli/src/linkcmd.ts`, `commands.ts`,
`slidecmds.ts`; `packages/web/src/slide/markupDom.ts` (link DOM), `env.tsx`
(the navigation callbacks), `TextSlot.tsx`, `BlockSlot.tsx`, `ShapeSlot.tsx`
(link clicks and the popover control), `present/Present.tsx`;
`packages/server/src/pptx/deck.ts` (hyperlink runs and relationships);
`packages/web/src/print/PrintView.tsx` (slide anchors). Worked examples live in
`templates/lectern/vocabulary.md` and `templates/nus-icl/vocabulary.md` (a Links
section with a contents entry), and the contents slide with links is
`decks/example/slides/s003.json` (ordered right after the title).

## Checks

`packages/core/test/links.test.ts` (parse, serialize, round-trip, target
parsing, the check finding); `packages/cli/test/link.test.ts` (set, clear,
refusals, `slide list`); `packages/server/test/pptx.test.ts` (inline slide-jump
and external hyperlink runs, a dangling link left out); the prompt golden
snapshot. The browser check (clicking a slide link in the viewer and present
mode, and reading the PDF link annotation) is left to the PC e2e run, which is
not available in this sandbox.
