# Chrome: the editor's look

## Demand

- Install impeccable and import cavitas's style: the editor chrome (panels,
  toolbar, comment threads) follows cavitas's design; the slide content
  follows the deck pack, not cavitas. *(user, 2026-10-12)*
- Load the impeccable skill before any UI work; use the theme in
  `theme/cavitas`. *(user, 2026-10-12)*
- Of the top-left corner (the toggles, the mode pill and the rail of slide
  thumbnails): "the spacing and mergins feels werid". *(user, 2026-10-12)*
  One spacing system, taken from cavitas: one screen gutter, one panel
  padding, one thumbnail rhythm, thumbnails centred in the rail.
- Shadcn UI for interface chrome; mobile first, at least 200 px wide; no
  emoji anywhere (the user is on Windows). *(user, standing rules)*

## Behaviour

- The slide is the scene: a light grey canvas (`#ebebea`) with the slide drawn
  white on a hairline, as large as the space between the rail and the panel
  allows. Floating glass carries the chrome: the rail of live thumbnails on the
  left, the panel (328 px, 12 px inset, 24 px radius, tabs at the foot) on the
  right, the control row at the top, the comment toolbar at the foot.
- Spacing is three tokens in `styles.css`, all from cavitas: `--gutter`
  (12 px, cavitas's `--panel-inset`) is the distance from the window to every
  floating pane on the left, the right and the top; `--panel-pad` (12 px,
  cavitas's panel body `px-3`) is the inner padding of both glass panels, the
  rail and the right panel, with the scrollbar's gutter counted inside it;
  `--thumb-pad` (half the panel padding) is the selected highlight's padding
  on all four sides. The rail and the panel start at `--chrome-top`: one
  gutter below the control row.
- Each rail thumbnail is centred in the rail, its left inset equal to its
  right; its number is a small mono label inside the card's lower-left
  corner, so no number column pushes it off centre. Consecutive thumbnails are
  one panel padding apart (twice the highlight padding), and the first sits as
  far from the rail's top as from its sides.
- Achromatic: ink, greys and hairlines of translucent ink; pills for controls;
  6 px for cards; mono tabular figures for every number and id; nothing in the
  chrome above 13 px. The one filled button is the action that sends or leaves
  a file.
- Danger red is spent on warnings about the slide (an overflowing slot, a
  failed hook); severity dots in the Warnings tab are red, amber and blue as
  `WARNINGS.md` asks; comment pins and the user's chat bubbles are ink.
- Text contrast is at least 4.5:1 on every surface: muted ink `#4d4d4d`, faint
  ink `#616161`.
- Chrome drawn inside the slide (the overflow counter, a figure's state) keeps
  11 px on screen at any zoom.
- Below 900 px the rail and panel close by default and open as sheets; the
  board scrolls column by column on a phone.

## Never

- Slide content styled by chrome tokens.
- A white canvas around a white slide (cavitas's canvas is white because the
  structure is the scene; here the slide's edge would vanish).
- A shadow inside a pane; a second filled surface inside a filled surface.
- A screen gutter that differs between the left, the right and the top; a
  pane's padding different from the other pane's; a number column beside the
  thumbnail that the right side does not balance; a highlight wider on one
  side than the other; thumbnails that touch while the rail's top inset is
  large.
- `OpenAI Sans` bundled: it is listed first and falls back to system fonts.

## Where it lives

`packages/web/src/styles.css`, `packages/web/src/ui/`, `packages/web/PRODUCT.md`,
`theme/cavitas/`.

## Checks

`e2e/rail-spacing.mjs` (at 1440x900 and 390x844, rail open: the three
gutters, every thumbnail's left and right inset, the gaps between thumbnails,
and the selected highlight's four paddings, each within 1 px);
`impeccable detect --json src` (no findings, 2026-10-12); the contrast figures
above were computed per surface; side-by-side with `~/cavitas/scene.html`.
