# Chrome: the editor's look

## Demand

- Install impeccable and import cavitas's style: the editor chrome (panels,
  toolbar, comment threads) follows cavitas's design; the slide content
  follows the deck pack, not cavitas. *(user, 2026-10-12)*
- Load the impeccable skill before any UI work; use the theme in
  `theme/cavitas`. *(user, 2026-10-12)*
- "remove red bit": the red overflow counters and the comment pins drawn on
  the slide in Edit mode are gone. *(user, 2026-10-12)*
- Shadcn UI for interface chrome; mobile first, at least 200 px wide; no
  emoji anywhere (the user is on Windows). *(user, standing rules)*
- "remove (red), move = blue. in cavitas, the left and right panel button is
  within the panel and they do not move (size or position) when panel opens or
  closed. u break this. fix." Red marked the page counter (previous, "1 / 2",
  next); blue marked the Edit / Comment / View pill, moved out of the rail's
  column to the top of the canvas beside the rail. *(user, 2026-10-12)*
- "if the panel is closed, they are align left just next to panel open button.
  when left panel is opened, they stay to the right of the left panel" (the
  mode pill). *(user, 2026-10-12)*
- "edit so that default the panel is opened for one slide only. we dont do
  multi slide management for now" *(user, 2026-10-12)*

## Behaviour

- The slide is the scene: a light grey canvas (`#ebebea`) with the slide drawn
  white on a hairline, as large as the space between the rail and the panel
  allows. Floating glass carries the chrome: the rail of live thumbnails on the
  left, the panel (328 px, 12 px inset, 24 px radius, tabs at the foot) on the
  right, the mode pill at the top, the comment toolbar at the foot.
- Each pane's toggle stands inside the pane, in its header row, as in
  cavitas: the rail's header holds Every deck and the rail toggle in one pill;
  the panel's header holds the panel toggle after the inbox. The toggles are
  one fixed element each, laid over the pane's header at a fixed corner
  (`--corner-x`: the inset, the pane's hairline and the header padding). A
  closed pane moves off-screen by transform and is hidden, kept mounted;
  only the toggle stays, at the same spot and size, as a small glass pill.
  Opening or closing either pane moves and resizes no toggle, at any width.
- The mode pill stands at the top, one gap (`--corner-gap`) to the right of
  the rail toggle's pill while the rail is closed, and one gap to the right
  of the rail while it is open. Its top never changes.
- One slide in focus: the editor opens with the rail closed, so the page
  shows the current slide with the panel open beside it. The rail's toggle
  still opens it; an explicit open or close is remembered per browser
  (`localStorage` `folio.rail`), and with nothing stored the rail is closed.
- There is no page counter: slides change by the rail's thumbnails and by the
  keyboard (PageUp/PageDown always, arrows outside a text slot).
- Achromatic: ink, greys and hairlines of translucent ink; pills for controls;
  6 px for cards; mono tabular figures for every number and id; nothing in the
  chrome above 13 px. The one filled button is the action that sends or leaves
  a file.
- Danger red is spent on warnings about the slide (an overflowing slot, a
  failed hook); severity dots in the Warnings tab are red, amber and blue as
  `WARNINGS.md` asks; comment pins and the user's chat bubbles are ink.
- Text contrast is at least 4.5:1 on every surface: muted ink `#4d4d4d`, faint
  ink `#616161`.
- Chrome drawn inside the slide (a figure's state) keeps 11 px on screen at
  any zoom. An overflowing slot shows only its thin danger outline.
- Below 900 px the panel also closes by default and open as sheets (the
  rail down the left edge, the panel from the bottom); the toggles keep their
  corners, and the board scrolls column by column on a phone.

## Never

- Slide content styled by chrome tokens.
- A white canvas around a white slide (cavitas's canvas is white because the
  structure is the scene; here the slide's edge would vanish).
- A shadow inside a pane; a second filled surface inside a filled surface.
- An overflow badge drawn on the slide. *(user, 2026-10-12)*
- `OpenAI Sans` bundled: it is listed first and falls back to system fonts.
- A page counter (previous, "n / m", next) in the chrome.
- The rail open by default: the editor is for one slide at a time until the
  user asks for multi-slide management.
- Toggles floating outside their panes, or a toggle that moves or changes size
  when its pane opens or closes.

## Where it lives

`packages/web/src/styles.css`, `packages/web/src/ui/`, `packages/web/PRODUCT.md`,
`theme/cavitas/`.

## Checks

`e2e/chrome-toggles.mjs` measures the toggles and the mode pill with both
panes open, the rail closed and the panel closed, at 1440x900 and 390x844;
and checks that a fresh browser opens with the rail closed and that an opened
rail stays open across a reload, with the toggle in place.

`impeccable detect --json src` (no findings, 2026-10-12); the contrast figures
above were computed per surface; side-by-side with `~/cavitas/scene.html`.
