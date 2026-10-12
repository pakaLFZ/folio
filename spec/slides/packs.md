# Slides: portable template packs

## Demand

- "A framework that can allow me to create page templates, and export to pdf,
  and better allow me to see changes in real time ... Aim it like ppt
  alternative but designed for agent." *(user)*
- Templates are the template manager of `deliverables/CLAUDE.md`, that is,
  slidekit's kind catalog: one standard defined once, named profiles for
  exceptions. *(user)*
- "the deck template, of course, should be portable and made to be
  generalized". The ALF/NUS look is one theme among many, never baked into
  folio. *(user, 2026-10-12)*
- For the first template, "have a taste of" the `01_co2-movement` deck: copy
  its geometry and style by hand; do not import it. A pptx importer is a later
  step and needs the user's go-ahead. *(user)*
- Build on json-render core; learn its style. *(user)*
- "edit so that for deck template there is this option of a note explain when
  and how to use the template" *(user, 2026-10-12)*

## Behaviour

- A pack is one folder, `templates/<pack>/`: `pack.json` (theme and layouts),
  its fonts, images and hooks. Copied to another machine it works unchanged:
  no absolute path, no machine, no project vocabulary in folio itself.
- Three layers: the **theme** (canvas in pt, fonts, text roles, backgrounds),
  the **layout** (slot boxes against the theme's canvas), the **slide**
  (content only). A slide names its layout; a deck names its pack and version
  (`"template": "nus-icl@1"`).
- A slot has a box `[x, y, w, h]` in pt, a role (`title`, `subtitle`, `body`,
  `label`, `caption`, `note`, `figure`) and, for text, a line limit (declared,
  or the whole lines its box holds). The role fixes font, size, weight, line
  height, alignment, anchor, case and colour; a named style profile (`style`)
  covers an exception such as a cover title, and is still defined once in the
  pack.
- Background variants are part of the theme (`plain`, `smoke`, `khaki`,
  `black` in `nus-icl`); a slide switches variant, never paints a fill.
  Decorations (marks, a wordmark) belong to a layout and may be limited to
  some variants.
- The template decides the background: a slide without a `background` prop
  renders with the pack's `defaultBackground`. The editor offers no
  background control ("the background should be part of the deck template",
  user, 2026-10-12); the optional per-slide `background` prop remains in the
  slide schema for agents.
- The pack's `rules` hold its house rules (character limits by role,
  guidance such as the passive voice); folio's core holds none.
- A layout may declare `aliases` (`{"body": "note"}`) so a slide written for
  another pack renders, checks and draws hooks under this pack's slot names.
- The json-render catalog and `catalog.prompt()` are generated from the pack
  at load time; a new pack or layout needs no code. `folio prompt <deck>`
  prints the agent instructions.
- **Usage note.** A layout, and the pack itself, may carry an optional
  `usage`: `{"when": "...", "how": "..."}`. `when` is one plain sentence on
  when to choose it; `how` (optional) says which slot holds what, line limits
  and figure hooks. Plain sentences, no markup. Two fields rather than one
  string, because the two readers need different parts: a person scanning the
  Insert grid needs only "when", in a line short enough to sit under a card;
  an agent filling a slide needs "how" as well. The name is `usage`, not
  `note`, because `note` is already a role and a slot name.
  - A pack without notes stays valid. A wrong shape is refused with the path
    and the fix, e.g. `layouts.title.usage: must be an object {"when": "...",
    "how": "..."}`, `layouts.title.usage.when: is empty; say in one plain
    sentence when to choose this`, `layouts.title.usage: unknown key "note";
    a usage note holds only "when" and "how"`.
  - Where it shows: `folio prompt` prints `When:` and `How:` lines between a
    layout's description and its slots, and the pack's own note under the
    first line; the editor's layout cards show `when` under the layout name
    and the whole note as the card's tooltip (see `editing.md`). The pack-level
    note is for agents only; the editor does not show it.
  - It lives in `pack.json`, so `folio pack export` and `import`, which copy
    the folder, carry it unchanged; `folio pack schema` describes it.
  - Example (`nus-icl`, `title`):
    `"usage": {"when": "The opening slide of a talk, or a break that starts a
    new part of it.", "how": "title holds the talk or section name in at most
    two lines; subtitle adds one qualifying phrase and may stay empty; author
    names the speaker, with the affiliation or date on a second line. ..."}`
- `folio pack schema` prints the JSON Schema of `pack.json`; `folio pack check
  <dir>` validates a folder and names every bad path; `folio pack export
  <deck>` copies the pack a deck uses; `folio pack import <dir|git-url>`
  validates and installs one, moving a replaced pack to `templates/.archive/`.
- `nus-icl` holds `title`, `note-figure` and `three-figures`, copied by hand
  from the 960 x 540 pt deck; Liberation Sans (OFL) stands in for Arial.
  Each layout and the pack carry a usage note.

## Never

- A per-slide box move, resize, font or size. Geometry belongs to the
  template; changing it changes every slide that uses it. A per-slide override
  recreates the "many standards" problem the user rejected on 2026-10-09.
- Theme values compiled into folio (no built-in canvas, font or colour).
- Deck-specific code in a pack, or a pptx importer before the user says so.

## Status

- The pptx importer (PLAN step 10) is not built; it waits for the user.

## Where it lives

`packages/core/src/pack.ts`, `theme.ts`, `catalog.ts`, `schema.ts`
(`resolveAliases`), `templates/nus-icl/`, `packages/cli/src/packcmds.ts`,
`packages/web/src/slide/LayoutView.tsx`.

## Checks

`packages/core/test/core.test.ts` (pack load, line limits, usage note
loaded, old pack without notes valid, wrong shapes refused by path, golden
`catalog.prompt()` with the notes), `pure.test.ts` (aliases), `folio pack check templates/nus-icl`.
