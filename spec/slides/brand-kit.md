# Slides: the deck brand kit (a deck-level theme override)

## Demand

- A deck should be able to override its **brand** — the fonts, the colours and
  the logo — without editing the pack and without touching the slide geometry.
  The pack exposes these three things as **named tokens**; the deck overrides
  the tokens, not the values scattered through every layout. *(proposed,
  2026-10-28; a competitor gap, not yet asked by the user — see Status)*
- Reading of the existing model, to be confirmed: a pack already names colours
  once (`colors`, `packages/core/src/colors.ts`) and ships fonts as a list of
  files (`fonts`); a text role fixes its look once in `roles`
  (`textstyle.ts`); a logo today is not a token at all — it is a per-layout
  `decoration` holding its own `image` and `text` (the `nus-icl` wordmark and
  the two marks on its `title` and `separator` layouts), and the wordmark is
  one `roles` entry named by that decoration. *(from code)*
- The brand override must sit with the deck, beside its `template` pin
  (`deck.json`), be validated by the pack's own types the way slide overrides
  are (`overrides.md`), and never change a box, a line limit or a role's size.
- "top prioritiy is customized overwrite > slide's own style" *(user,
  2026-10-13)*, read here one level up: a deck's brand override wins over the
  pack's brand, and a slide's override still wins over both.

## Behaviour

### The tokens the pack exposes

Three named maps, all optional so every existing pack stays valid:

- **`colors`** (already exists, unchanged). The named colour tokens:
  lower-case names to hex values. `ink` is reserved for the background's ink
  and is not a token.
- **`brand.fonts`** (new). Font tokens: a lower-case name to a font **family**
  that the pack's `fonts` list already ships, e.g.
  `{"body": "Liberation Sans", "display": "Roboto", "mono": "Liberation Mono"}`.
  A text role may then write a token in its `font` field (`"font": "display"`)
  instead of a family. A `font` that is not a token stays a family name, so
  packs and roles written before the brand kit still load and render.
- **`brand.logo`** (new). The one brand logo: an image mark and/or a wordmark
  text, defined once.
  ```json
  "brand": {
    "logo": {
      "image": "images/logo.svg",
      "wordmark": "DENG GROUP",
      "style": "wordmark",
      "backgrounds": null
    }
  }
  ```
  - `image`: a path relative to the pack folder, or null for none;
  - `wordmark`: the brand text, or null for none (at least one of `image` and
    `wordmark` must be non-null);
  - `style`: the name of a `roles` entry that styles the wordmark text;
  - `backgrounds`: null means every background, else the names the logo may
    appear on (the same field as a decoration's `backgrounds`).
- A layout places the logo with a decoration that names it instead of
  repeating the image and text: a `decoration` may carry `"logo": true` in
  place of its own `image` and `text`, keeping its own `box` and
  `backgrounds`. A pack with no `brand.logo` is valid; its decorations keep
  their own `image`/`text` as today. The `nus-icl` two-marks-side-by-side
  title stays per-layout decorations (it is two marks, not the one brand
  logo).

### How a deck names its brand

`deck.json` gains one optional field, `brand`, the deck's override of the
pack's tokens. It mirrors the slide's `overrides` shape and is written beside
the existing `template` pin:

```json
{
  "id": "cf0014b917bb00fa",
  "title": "Example deck",
  "template": "nus-icl@2",
  "brand": {
    "fonts":  { "display": "Liberation Sans" },
    "colors": { "magenta": "#003366" },
    "logo":   { "image": "brand/logo.svg", "wordmark": "MY LAB" }
  }
}
```

- `fonts`: a token to a family the pack ships (the file lives in the pack).
- `colors`: a token to a new hex value.
- `logo`: a `DeepPartial` of `brand.logo` laid over the pack's. A deck's
  `image` path is relative to the deck folder (deck-owned asset, like a
  figure), so a deck can bring its own mark without touching the pack.
- A deck with no `brand` renders exactly as today.

### Validation and merge

- The type of `brand` is derived from the pack's own schemas, the same
  mechanism as slide overrides (`overrides.ts` `loosen`): defaults removed,
  every field optional, unknown keys refused. `fonts` and `colors` are records
  of non-empty names to non-empty values; `logo` is the logo schema with every
  field optional.
- The deck's `brand` is deep-merged over the pack's tokens (objects merge,
  scalars and the `backgrounds` list replace), then the merged theme is
  re-checked by the pack's own reference checks: a font token must name a
  family the pack ships, a colour token a hex, the logo's `style` a role, its
  `backgrounds` names the theme's backgrounds, and every slot's `font`/`color`
  reference that resolves through a token must still resolve. An override
  cannot make a theme the pack would refuse.
- Precedence: deck `brand` > pack tokens. Nothing else changes: a slide's
  `overrides` still win over the (merged) theme, and a slide's `background`
  prop keeps its place.
- Everything downstream reads the merged theme (`slideLayout`'s counterpart
  for the deck): the renderer, the browser, measurement, overflow warnings,
  `folio check`, `folio pdf`, shots, rail thumbnails and the agent prompt
  (`catalog.prompt`). A `font` token in a role is resolved through the merged
  tokens before the family is looked up; a `color` token resolves the same way
  as today (`colors.ts`).
- Geometry is untouched: no box, line limit, role size, weight, line height,
  background fill or ink changes unless a colour token a role names is
  remapped (a colour change, never a size or a position).

### Refusals

- An invalid brand is refused naming its JSON path and what was expected, as
  slide overrides are:
  - `brand.fonts.display: "Comic Sans" is not a font family of pack nus-icl
    (known: Liberation Sans, Roboto, Liberation Mono)`;
  - `brand.colors.magenta: "navy" is not a hex colour; write "#003366"`;
  - `brand.logo.style: "wordmark2" is not a role of the pack (roles: ...)`;
  - `brand.logo.backgrounds: "navy" is not one of the theme's backgrounds`;
  - `brand.foo: unknown key; a brand holds only "fonts", "colors" and "logo"`.
- A deck file edited by hand with an invalid brand renders with the pack's
  brand (no part of the bad override is applied) and carries one
  `FOLIO-SPEC-001` per problem at `/brand/...`.

### Agents

- `folio brand <deck>` prints the deck's resolved brand, one `path = value`
  line each (`--json` for the object), and `folio brand <deck>
  colors.magenta=#003366 logo.wordmark="MY LAB" [--clear logo.image]` sets and
  clears in one revision-checked write, mirroring `folio override`.
- HTTP: `GET /<deck>/brand` gives `{brand, entries, problems}`; `POST` with
  `{"set": {path: value}, "clear": [path]}` and an optional `If-Match`.
- `folio prompt` names the three tokens, shows the pack's current values, and
  says a deck may override them in `deck.json`'s `brand` without editing the
  pack or any layout.

## Never

- A deck brand that changes a box, a line limit, a role's size, weight or line
  height, a background fill or ink, or the canvas: the brand is fonts, colours
  and the logo only. Geometry stays in the pack.
- Editing the pack to rebrand one deck, or a deck writing into
  `templates/<pack>/`.
- A second pack-wide or deck-wide fallback beside the layouts' backgrounds
  (the standing rule of `packs.md`).
- A brand override that bypasses validation: a value TypeScript would refuse,
  an unknown key dropped quietly, or a merged theme the pack would refuse.
- Concatenating arrays when merging (`backgrounds` replaces, never appends).
- Applying the valid part of an invalid brand.
- A silent brand override that does not show in `folio brand` and in `folio
  prompt`.
- Bundling a new font file the deck names but the pack does not ship (for now:
  a deck remaps among the pack's families; bringing a deck's own font file is
  a later step and needs its own decision).
- Duplicating the brand colours in a new `brand.colors` beside the existing
  `colors`: colours stay one named map.
- Making `nus-icl`'s two-marks-title a single brand logo: it is two marks with
  per-background variants, and stays per-layout decorations.

## Status

Built (2026-10-28), per Claude's calls:

- **No new `brand.fonts` namespace.** A deck's `brand.fonts` remaps the pack's
  existing `fonts` list **by family name** (the key must be a family the pack
  ships, the value a shipped family or a generic CSS family); `brand.colors`
  remaps the pack's existing `colors` by name. An unknown key is refused naming
  the pack's keys.
- **No deck-owned font files.** A deck remaps among the pack's shipped families
  and generic CSS families only.
- **Logo as proposed.** The pack declares `brand.logo` (image/wordmark/style/
  backgrounds); a layout places it with a `decoration` carrying `"logo": true`;
  a deck's `brand.logo` is a partial laid over the pack's, its `image`
  deck-relative when the deck brings one.

The code lives in `packages/core/src/brand.ts` (schemas, merge, `resolveBrand`,
`themedPack`), `pack.ts` (the `brand` token and the `logo: true` decoration),
`theme.ts` (`fontFamilyOf` resolves the remap), `deck.ts` (`brand` on the deck
schema), `catalog.ts` (prompt lines), `packages/server/src/routes-brand.ts`,
`deckstore.ts` (revision-checked `writeBrand`), `pptx/*` (the theme and runs
apply the merged colours/fonts), and `packages/cli/src/brandcmd.ts`
(`folio brand`).

The two open points are now decided: font remaps use the existing `fonts` list
(no `brand.fonts`), and a deck may not bring its own font file for now.

## Where it lives (proposed)

`packages/core/src/brand.ts` (the token schemas, merge and resolution, the
merged-theme type), `deck.ts` (`brand` on `deckSchema`), `theme.ts`
(`fontFamilyOf` resolves a token through the merged tokens; `textSlots` uses
the merged roles), `pack.ts` (`brand` in `packSchema` and its reference
checks), `catalog.ts` (prompt lines), `packages/server/src/routes-brand.ts`
and `deckstore.ts`, `packages/cli/src/brandcmd.ts`,
`python/folio_client/client.py`. The deck-owned logo image is read relative to
the deck folder, as figures are.

## Checks (proposed)

`packages/core/test/brand.test.ts` (token schema: unknown keys refused by
path, a font token not naming a shipped family refused, a colour token not a
hex refused, a logo with both `image` and `wordmark` null refused; deep merge
over the pack's tokens with deck winning, `backgrounds` replacing whole; a
role's `font` token and `color` token resolving through the merged theme; a
deck with no `brand` and a pack with no `brand` both loading as today; old
packs and old roles still valid), `packages/server/test/brand.test.ts`
(`GET /<deck>/brand` and the `POST` set/clear route, revision-checked, invalid
refused with nothing written), `e2e/brand.mjs` (a deck whose `brand` swaps the
logo and a colour renders the new logo and colour in the page, `folio pdf`
and a shot, with no box moved; `folio brand` prints the resolved values; an
invalid brand is refused by path).
