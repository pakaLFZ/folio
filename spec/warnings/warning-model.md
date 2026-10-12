# Warnings: one model for every problem

## Demand

- Overflow is a warning only, never a build failure. *(user)*
- The user asked for warning-management standards (LSP diagnostics, SARIF and
  similar) to be learned; every warning in folio (overflow, hooks, comments)
  follows the model recommended in `WARNINGS.md`. *(user, 2026-10-12)*

- "It must be easy to learn and use for agents" *(user, 2026-10-13)*: a
  slide that did not render is an error, never silence (FOLIO-RND-001, see
  `spec/slides/pdf.md`).

## Behaviour

- One record per warning, with LSP and SARIF names: a stable `code`
  (`FOLIO-OVF-001`), `severity` (error, warning, note; a label only),
  `kind` (fail, or open for a comment awaiting someone), `source`, a rendered
  `message` and its `args`, a `location` (deck, slide, slot, JSON path), an
  optional `fix` with its applicability, `state`, first and last seen, an
  optional acknowledgement, and a docs anchor. Every code is in one catalog;
  `folio codes` prints it as `docs/warnings.md`.
- FOLIO-RND-001 (error, source `render`): "Slide <slide> did not render:
  <reason>." Raised from the print page or the live view: the layout threw,
  nothing was drawn, or a text slot reported no measurement. Without a fresh
  measurement the last render warning is kept, as overflow warnings are.
- The `id` is a fingerprint of the code, deck, stable slide id, slot and
  subject, never of measured values, positions or times: a slide that moves
  keeps its warnings, and an overflow going from 9 to 10 lines is `updated`,
  not `new`.
- Each run is compared with the slide's previous run (stored per slide in
  `.folio/warnings/<slide>.json`): `new`, `unchanged`, `updated`, and `absent`
  for one that went away.
- `folio ack <id> --reason "..." [--until DATE]` acknowledges a warning
  (external, with a reason). An acknowledged warning leaves the default counts
  and is listed with `--all`; it disappears from the browser's Warnings tab,
  which shows only active warnings — "this panel we only show active ones"
  *(user, 2026-10-12)*. Reviewing or undoing an acknowledgement stays
  available via `folio ack` and `folio check --json`. An ack lapses when
  its date passes or the warning changes; an unused ack is reported
  (`FOLIO-ACK-001`). Comments cannot be acknowledged.
- Output: human lines with a total (errors, warnings, notes), `--json`,
  `--sarif` (SARIF 2.1.0), `--format github`. Exit 0 by default;
  `--max-warnings N` and `--fail-on new` exit 1; 2 is for usage or faults.
- In the browser: the slot's outline and counter, a dot on the rail, the
  error and warning total as the Warnings tab's count, and the Warnings tab
  grouped by slide with Acknowledge (reason required). The per-slide group
  header line (position, id and title) was struck in red, "remove"
  *(user, 2026-10-12)*: rows stay as they are, groups set apart by spacing
  only. The tab has no Active / With acknowledged switch: it always shows
  only active warnings, list starting directly under the header.

## Never

- A warning that fails a build by default.
- Fingerprints that include a measured value or a slide position.
- A per-slide header line in the Warnings tab.
- An Active / With acknowledged switch in the panel.
- A render failure that counts as zero warnings. *(user, 2026-10-13)*

## Status

- The SARIF enum values were checked against the OASIS schema on 2026-10-12;
  the agent-specific example in `WARNINGS.md` rests on press coverage only.

## Where it lives

`packages/core/src/warnings.ts`, `baseline.ts`, `report.ts`,
`packages/server/src/checks.ts`, `packages/cli/src/report.ts`, `packcmds.ts`
(`ack`, `codes`), `packages/web/src/warnings/`.

## Checks

Unit tests (fingerprint stable across values, baseline states, acks lapsing
and unused), `folio check --json | --sarif | --format github`.
