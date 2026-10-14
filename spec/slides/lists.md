# Slides: bullet and numbered lists in text

## Demand

- "ask codex to give text proper bulletpoint and number lists support" *(user, 2026-10-14)*.
- The details below are my choices *(Claude, 2026-10-14; the user said "make
  decisions urself")*; the user may reverse any of them.

## Behaviour

- **Where.** Any multi-line text slot that takes character formatting
  (`rich-text.md`): text boxes, note, caption, label, and text/card/callout
  blocks. Not titles, not code blocks.
- **Stored form.** The slot stays one JSON string; no second format. Each
  line is a paragraph. A line starting with `- ` is a bullet item, a line
  starting with `1. ` (any number then `. `) is a numbered item. Two leading
  spaces per level nest it, up to level 3. Numbers in the string are not
  trusted: a numbered run is renumbered from 1 on render, and a nested or
  interrupted run restarts. Character markup (`[[...|...]]`, `**...**`) works
  inside items. A literal leading `- ` that is not a bullet is written `\- `.
- **Render.** Real lists with a hanging indent: the marker sits in the
  margin, wrapped lines align with the item text, not the marker. Markers
  per level: `•`, `–`, `▪` for bullets; `1.`, `a.`, `i.` for numbers. Marker
  colour and size follow the item's first character run. Spacing between
  items follows the pack's paragraph spacing. Edit, View, thumbnails, print,
  PDF and shots render identically, and overflow is measured on this layout.
- **Editing (Edit mode, caret in the slot).**
  - Typing `- ` or `* ` at the start of a line makes it a bullet item;
    `1. ` makes it a numbered item. Ctrl+Z right after turns it back into
    the typed characters.
  - Enter in an item starts a new item of the same kind and level; Enter on
    an empty item ends the list (the line becomes plain). Shift+Enter breaks
    the line inside the item.
  - Tab indents an item one level (max 3), Shift+Tab outdents; outdenting
    level 1 makes it plain. Backspace at the start of an item removes its
    marker first.
  - Ctrl+Shift+8 toggles bullets and Ctrl+Shift+7 toggles numbering on the
    selected lines (Google Slides keys), switching kind if already a list.
  - The floating character toolbar gains two toggle buttons, Bullets and
    Numbering, that do the same and show pressed when every selected line
    is that kind. Nothing is added to the Slide tab.
- **Agents.** `folio prompt` documents the `- ` / `1. ` / indentation form.
  A line with a bad indentation (odd spaces, level above 3) is refused by
  path and line with its repair.
- **PPTX.** Each item is an `a:p` with `lvl`, `marL` and a negative
  `indent`, `a:buChar` for bullets and `a:buAutoNum` (`arabicPeriod`,
  `alphaLcPeriod`, `romanLcPeriod`) for numbers, so lists stay editable
  lists in PowerPoint.

## Never

- Lists in titles or code blocks.
- Typed numbers rendered as-is instead of renumbered.
- List controls in the Slide tab.

## Status

- Specified 2026-10-14; implementation in progress.

## Where it lives

`packages/core/src/markup.ts` (paragraph and list parsing), `writecheck.ts`;
`packages/web/src/slide/markupDom.ts`, `TextSlot.tsx`,
`RichTextToolbar.tsx`; `packages/server/src/pptx/`; `e2e/lists.mjs`.
