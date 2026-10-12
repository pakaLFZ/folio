# folio

- **How we work** is `spec/process/collaboration.md`, the default for every
  request: marked-up screenshots (red removes, blue moves or redesigns), one
  agent per task in parallel worktrees, Claude merges and restarts the user's
  server on 4310, one full parallel test run at the end.
- **The spec decides.** `spec/` records every feature as the user described it
  (see `spec/README.md`). When the user asks for a change, restate the new
  demand and confirm it, update the spec file, then change the code. A file in
  `spec/` holds at most 500 lines and covers one topic.
- `PLAN.md` is the one design record (requirements in the user's words, the
  design, deviations, status); add to it, never start a second plan.
- pnpm only; TypeScript; Python only for hooks and `python/`. Core
  (`packages/core`) takes values and returns values: no paths, files, DOM, CLI
  or printing. Files stay under 500 lines (split at 400), functions under 40.
- Load the impeccable skill before UI work; the chrome follows
  `theme/cavitas/`, slide content follows its pack.
- Never import `reference/pptx/01_co2-movement.pptx` (step 10 needs the user);
  lifted once, 2026-10-13, for `nus-icl` v2, read from it with the user's
  go-ahead. A pptx importer still needs the user.
- Checks: `bash e2e/run-all.sh` runs every check in parallel (cap
  `FOLIO_E2E_JOBS`), one line each with passes and seconds, logs under
  `scratch/e2e/`. Each check copies `e2e/fixtures/decks` into its own
  workspace under `scratch/e2e/` and serves it on a free port (`e2e/lib/`),
  so runs never share a port or touch `decks/`. One check alone:
  `node e2e/<name>.mjs` or `bash e2e/run-all.sh <name> ...`. No check uses a
  fixed port; leave 4310 to the user's server. Stop a server by its PID and
  confirm with `ps -p`.
- The web app must be rebuilt (`pnpm build:web`) before browser checks see a
  change.
