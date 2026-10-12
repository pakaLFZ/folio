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

## Behaviour

- The slide is the scene: a light grey canvas (`#ebebea`) with the slide drawn
  white on a hairline, as large as the space between the rail and the panel
  allows. Floating glass carries the chrome: the rail of live thumbnails on the
  left, the panel (328 px, 12 px inset, 24 px radius, tabs at the foot) on the
  right, the control row at the top, the comment toolbar at the foot.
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
- Below 900 px the rail and panel close by default and open as sheets; the
  board scrolls column by column on a phone.

## Never

- Slide content styled by chrome tokens.
- A white canvas around a white slide (cavitas's canvas is white because the
  structure is the scene; here the slide's edge would vanish).
- A shadow inside a pane; a second filled surface inside a filled surface.
- An overflow badge drawn on the slide. *(user, 2026-10-12)*
- `OpenAI Sans` bundled: it is listed first and falls back to system fonts.

## Where it lives

`packages/web/src/styles.css`, `packages/web/src/ui/`, `packages/web/PRODUCT.md`,
`theme/cavitas/`.

## Checks

`impeccable detect --json src` (no findings, 2026-10-12); the contrast figures
above were computed per surface; side-by-side with `~/cavitas/scene.html`.
