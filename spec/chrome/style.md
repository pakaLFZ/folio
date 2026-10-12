# Chrome: the editor's look

## Demand

- Install impeccable and import cavitas's style: the editor chrome (panels,
  toolbar, comment threads) follows cavitas's design; the slide content
  follows the deck pack, not cavitas. *(user, 2026-10-12)*
- Load the impeccable skill before any UI work; use the theme in
  `theme/cavitas`. *(user, 2026-10-12)*
- Shadcn UI for interface chrome; mobile first, at least 200 px wide; no
  emoji anywhere (the user is on Windows). *(user, standing rules)*
- "make the whole page default theme light background (almost white). add
  theme option." *(user, 2026-10-12)* This overrides the earlier grey canvas:
  every page (editor, inbox board, landing) sits on an almost-white page by
  default, and a theme control offers Light, Dark and System.

## Behaviour

- The slide is the scene: an almost-white page (`#fafafa` in Light) with the
  slide drawn as a sheet on it, a hairline edge and the faintest lift, as large
  as the space between the rail and the panel allows. The sheet keeps its
  pack's colours in every theme: `.folio-slide` sets its own ink and the
  light danger red, so nothing inherited from the chrome reaches it. Floating
  glass carries the chrome: the rail of live thumbnails on the left, the panel
  (328 px, 12 px inset, 24 px radius, tabs at the foot) on the right, the
  control row at the top, the comment toolbar at the foot.
- Achromatic: ink, greys and hairlines of translucent ink; pills for controls;
  6 px for cards; mono tabular figures for every number and id; nothing in the
  chrome above 13 px. The one filled button is the action that sends or leaves
  a file.
- Danger red is spent on warnings about the slide (an overflowing slot, a
  failed hook); severity dots in the Warnings tab are red, amber and blue as
  `WARNINGS.md` asks; comment pins and the user's chat bubbles are ink.
- Text contrast is at least 4.5:1 on every surface, in both themes (computed
  with frosted panes composited over the page; lowest pair listed per theme).
- Every chrome colour is a custom property in `packages/web/src/styles.css`;
  Light is the default set and `:root[data-theme="dark"]` redefines it. No
  component writes a hex or rgb colour of its own, except the comment marks,
  which are drawn on the slide and follow it.

### Theme tokens

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `canvas` | `#fafafa` | `#181818` (cavitas dark scene) | the page behind everything |
| `surface` | `#ffffff` | `#232325` | cards, the deck list, tooltips |
| `raised` | `#ffffff` | `#2e2e31` | inputs, the active pill in a well |
| `ash` | `#f0f0f0` | `#333336` | a selected row |
| `sunken` | `#f0f0f0` | `#111113` | the well of tabs and segmented controls |
| `column` | ink 3.5 % | white 4 % | the board's columns |
| `whisper` | ink 4 % | white 6 % | hover |
| `line` / `line-soft` / `line-strong` | ink 12 / 7 / 24 % | white 14 / 8 / 28 % | hairlines |
| `panel-fill` (glass) | white 72 % | `#242426` 78 % | the frosted panes |
| `ink` | `#000000` | `#f2f2f2` | text, pins, the solid button |
| `on-ink` | `#ffffff` | `#111111` | text on an ink fill |
| `ink-muted` | `#4d4d4d` | `#bdbdbd` | secondary text |
| `ink-faint` | `#616161` | `#a1a1a1` | tertiary text, counts |
| `danger` / `caution` / `info` | `#a12b26` / `#8a5a00` / `#2a5d8f` | `#ff8a80` / `#e6b14e` / `#8ab8e6` | warnings |
| `paper` | `#ffffff` | `#ffffff` | the sheet under a slide still loading |

Lowest text contrast: Light, faint on `ash` 5.43:1; Dark, faint on `ash`
4.87:1. Page luminance: Light 0.956, Dark 0.009.

### The theme control

- An icon button (sun, moon or monitor for the current choice) opens a menu
  with Light, Dark and System. It stands in the editor panel's header beside
  the inbox icon, in the inbox board's top bar and in the landing header.
- The choice is kept in `localStorage` under `folio-theme` (read and written
  inside try/catch); with nothing stored, or storage blocked, it is Light.
  System follows `prefers-color-scheme` and changes with it while the page is
  open.
- The resolved theme is `data-theme` on `<html>`, set by an inline script in
  `index.html` before the first paint, so a dark page never flashes white.
- The print page (`?print`, `folio pdf`) is never themed: the script leaves it
  without `data-theme`, and it prints on white.
- Chrome drawn inside the slide (the overflow counter, a figure's state) keeps
  11 px on screen at any zoom.
- Below 900 px the rail and panel close by default and open as sheets; the
  board scrolls column by column on a phone.

## Never

- Slide content styled by chrome tokens.
- A grey page by default (the old `#ebebea` canvas): the user asked for an
  almost-white page *(user, 2026-10-12)*. The slide's edge is kept by a
  hairline and the faintest lift, never by greying the page.
- A slide edge carried by a heavy shadow or a coloured frame.
- Theming the slide: slide content, its background and the comment marks on it
  are the same in Light and Dark.
- A theme applied after first paint (a flash of the wrong page), or a print
  page that takes the dark set.
- A shadow inside a pane; a second filled surface inside a filled surface.
- `OpenAI Sans` bundled: it is listed first and falls back to system fonts.

## Where it lives

`packages/web/src/styles.css`, `packages/web/src/ui/`, `packages/web/PRODUCT.md`,
`theme/cavitas/`; the control in `packages/web/src/ui/ThemeSwitch.tsx`, the
pre-paint script in `packages/web/index.html`.

## Checks

`impeccable detect --json src` (no findings, 2026-10-12); the contrast figures
above were computed per surface; side-by-side with `~/cavitas/scene.html`. `e2e/theme.mjs`: with storage
cleared the editor and inbox pages have luminance at least 0.95; Dark is dark
and survives a reload; System follows an emulated colour scheme; the slide's
background is the same in both themes; body text contrast is at least 4.5:1
in both.
