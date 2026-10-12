# Hooks: figures a template draws

## Demand

- "for certain plots, consider allow it to things like a hook, meaning in this
  template, u do this auto run script to generate the plot, thus agent just
  need to input what to plot, and if things fucked up there will be warnings
  and stuff." *(user, 2026-10-12)*
- The first hook follows `.claude/skills/research-plot-style/SKILL.md`, "but
  make it optional for the package". *(user, 2026-10-12)*

## Behaviour

- A hook lives in its pack, `templates/<pack>/hooks/<name>/`: `hook.json`
  (name, version, inputs as a JSON Schema, command, runtime name, output
  format, dpi, timeout, mode, requirements) and its script.
- A layout's figure slot may name a hook; the slide gives only the inputs:
  `"fig:a": {"hook": "line-plot", "inputs": {...}}`. The inputs schema appears
  in `catalog.prompt()`, so agents know what to give.
- The script reads one JSON request (inputs, box in pt, dpi, output path) and
  writes the figure at exactly the box size; it is never cropped or rescaled
  afterwards. It reports problems as JSON lines `{"warning", "field"}`.
- A figure is cached by the hash of its inputs, box, dpi, hook version and the
  hash of every file in the hook folder: the same inputs never run twice; a
  changed script draws again.
- While a hook draws, the slot keeps its last good figure, faded, with a
  "drawing" mark. When something goes wrong the last good figure stays (or a
  placeholder) with a danger badge, and a warning names the case: inputs that
  fail the schema, by JSON path (`FOLIO-HOOK-001`); a non-zero exit with the
  stderr tail (`-002`); a timeout (`-003`); a printed warning (`-004`); a wrong
  output size (`-005`); an unconfigured runtime (`-006`); a paused hook
  (`-007`); a stale figure after a failed update (`-008`); an unmet
  requirement (`-009`); a hook the pack does not have (`-010`); a figure still
  being drawn for the first time (`-011`, a note).
- Every run is logged in `.folio/hooks/log/YYYY-MM-DD.jsonl`: key, inputs,
  exit, seconds, stderr tail, warnings.
- `nus-icl` ships `line-plot` (up to six series) in the research plot style:
  warm near-black ink, warm greys, one orange accent, bold left panel title,
  shared legend at the bottom, x grid only, sizes scaled from the 89 mm house
  sizes to the slot's width. The style is the pack's `style.py`; folio's core
  and `folio_hook` impose no style.

## Never

- Plotting code or styling in the slide: the agent gives inputs only.
- A failure that blocks the build or blanks the slide.
- Hooks that need cluster compute in v1, or anything sent to PBS.

## Where it lives

`packages/core/src/hooks.ts`, `hookdef.ts`, `packages/server/src/hooks/`
(`slots.ts`, `runner.ts`, `state.ts`, `routes.ts`),
`packages/web/src/hooks/useHooks.ts`, `slide/FigureSlot.tsx`,
`templates/nus-icl/hooks/line-plot/`.

## Checks

`e2e/hooks-queue.mjs` (13 checks, own workspace `e2e/workspace` with probe
hooks that sleep, fail, warn, crash or draw the wrong size).
