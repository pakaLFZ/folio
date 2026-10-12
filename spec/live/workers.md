# Live: agents writing in parallel

## Demand

- A **multi-worker workflow**: several agents build different slides in
  parallel. Many writers on one slide is not needed. *(user)*
- Editing must be fast. *(user)*
- "It must be easy to learn and use for agents" *(user, 2026-10-13)*
- "A product pitched at AI agents carries its target shape as documentation
  and as a refusal ... every refusal names what was missing and the command
  that fixes it." *(user's standing rule)* The dogfood of 2026-10-13 found
  `folio patch` accepting an unknown prop, a table row with too many cells
  and an unknown hook input key, printing only a new revision; the errors
  surfaced only on a later `folio check`.

## Behaviour

- A slide is one file, `decks/<deck>/slides/<id>.json`, a json-render flat spec
  whose root element is the layout. Its revision is the hash of its bytes, so
  an edit from any writer, a text editor included, changes it.
- `folio new <deck> --template LAYOUT --worker W` takes the next id under a
  lock and appends it to the order; `folio patch <deck>/<id> patch.json --rev R`
  applies an RFC 6902 patch only if the revision still matches (exit 3, and
  the server's 409, otherwise). Both work with or without a server running.
- Every write is atomic (temporary file, then rename) and appended to
  `.folio/log/YYYY-MM-DD.jsonl` with the worker's name.
- The HTTP API is the same for the browser, the CLI and `folio_client`:
  `PATCH /<deck8>/slides/<id>` with `If-Match`, `POST /<deck8>/slides`,
  duplicate, archive, order.
- **A write that breaks the slide's schema is refused.** `folio patch`,
  `folio new --props`, `PATCH /<deck8>/slides/<id>` and `POST /<deck8>/slides`
  check the slide as it would be written against its layout (after the
  slide's own overrides are applied, so a slot an override adds is a valid
  prop) and each hook call against the hook's input schema. A problem the
  write introduces answers 422 (CLI exit 2), nothing is written, the current
  revision is returned, and every problem is listed on its own line by JSON
  path: `/elements/s/props/foo: "foo" is not a slot of layout title; its
  slots are title, author (and background, overrides)`.
  - Only problems the write **adds** refuse it. A slide already broken by a
    hand edit still takes a patch that fixes one thing at a time, and an edit
    of an unrelated slot.
  - Warnings (overflow, character limits, missing figure files, hook runs)
    never refuse; only schema errors do.
  - The browser editor saves through the same route. It writes only text or
    null into text slots, a path into a figure slot and validated overrides,
    so a typing flow never meets a refusal; if it ever does, the save fails
    with the server's message and the slide keeps its stored revision.
- **Every refusal says what is allowed.** An unknown prop lists the layout's
  slots; an unknown hook input key lists the hook's keys; a wrong type names
  the expected shape with a tiny example; a figure slot whose hook call is
  wrong names `folio hook show <pack>/<hook>` for a full example. A table row
  of the wrong length says how many cells the table's columns need.
- Direct file edits cannot be refused, so `folio check` words the same
  problems the same way (`FOLIO-SPEC-001`, `FOLIO-HOOK-001`).
- `folio show` prints a slide with its revision; `folio prompt` prints the
  pack's agent instructions; `folio status` and `folio check` report.

## Never

- One file per deck (open-slide's `index.tsx`): parallel workers collide.
- A save that overwrites without a revision check.
- A write that prints a new revision for a slide that no longer matches its
  layout, leaving the error for a later `folio check`.
- A refusal that names only what is wrong (`Unrecognized key: "foo"`,
  `must NOT have additional properties`) without what is allowed.

## Where it lives

`packages/server/src/deckstore.ts`, `fsutil.ts`, `routes-deck.ts`,
`packages/core/src/writecheck.ts` (the problems a write may not add, and their
wording), `packages/core/src/hooks.ts` (`validateHookInputs`),
`packages/cli/src/deckcmds.ts`, `python/folio_client/`.

## Checks

`e2e/workers.sh` (two workers create 15 slides each at once and patch all 30
in parallel: ids unique, all in the order, every patch lands, the log names
each worker); `e2e/write-refusals.mjs` (patch, new and the HTTP route refuse
an unknown prop, a long table row and an unknown hook input with 422, the file
unchanged and the message listing what is allowed; a broken slide still takes
an unrelated patch); unit tests in `packages/core/test/writecheck.test.ts`.
