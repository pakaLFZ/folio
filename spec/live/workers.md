# Live: agents writing in parallel

## Demand

- A **multi-worker workflow**: several agents build different slides in
  parallel. Many writers on one slide is not needed. *(user)*
- Editing must be fast. *(user)*
- Dogfood, 2026-10-13: "An agent has no CLI to delete, reorder or duplicate
  slides (the editor rail can). `folio new` adds; nothing else." and "I
  rewrote deck.json `order` to 9 slides, but `folio pdf` still printed 10
  pages: a slide file not in `order` (s010) was still printed. Find out why
  ... An agent that edits `order` expects it to be the deck."
  *(user, 2026-10-13)*

## Behaviour

- A slide is one file, `decks/<deck>/slides/<id>.json`, a json-render flat spec
  whose root element is the layout. Its revision is the hash of its bytes, so
  an edit from any writer, a text editor included, changes it.
- `folio new <deck> --template LAYOUT --worker W` takes the next id under a
  lock and appends it to the order; `folio patch <deck>/<id> patch.json --rev R`
  applies an RFC 6902 patch only if the revision still matches (exit 3, and
  the server's 409, otherwise). Both work with or without a server running.
- `folio slide rm <deck> <id>[,<id>...]` archives the slides (never deletes:
  the files move to `slides/.archive/<date>/`, the rail's own Delete);
  `folio slide move <deck> <id> --to N | --after ID | --before ID` reorders
  one slide; `folio slide dup <deck> <id> [--after ID]` duplicates a slide,
  by default right after itself; `folio slide list <deck> [--json]` prints
  id, layout, title text and active warning count, in presentation order.
  Each goes through the same `DeckStore` method the editor rail's action
  calls (`archiveSlides`, `moveSlide`/`moveSlides`, `duplicateSlide`), so a
  write lands the same way whichever side makes it, and a running server's
  file watcher picks it up and publishes it to open browsers without a
  restart, the same as any other CLI write.
- **A slide file that exists but is not listed in `deck.json`'s `order`**
  (left behind by a hand edit of `order`, or written directly) still renders
  and prints: `slideOrder` appends every such file after the listed slides,
  sorted by id, so a slide a worker wrote before the order caught up is never
  silently dropped. This is deliberate, not a bug, but it must never be a
  silent surprise to an agent that edited `order` expecting it to be the
  whole deck: every such file is reported as `FOLIO-ORD-001` (a note, so it
  never fails a build) on `folio check`, `folio status`, the warnings API and
  `folio slide list`'s count, naming the slide and how to add it to `order`
  (`folio slide move`) or drop it (`folio slide rm`).
- Every write is atomic (temporary file, then rename) and appended to
  `.folio/log/YYYY-MM-DD.jsonl` with the worker's name.
- The HTTP API is the same for the browser, the CLI and `folio_client`:
  `PATCH /<deck8>/slides/<id>` with `If-Match`, `POST /<deck8>/slides`,
  duplicate, archive, order.
- `folio show` prints a slide with its revision; `folio prompt` prints the
  pack's agent instructions, including that `folio new` only adds and the
  `slide` subcommands are how to remove, reorder or copy one; `folio status`
  and `folio check` report.

## Never

- One file per deck (open-slide's `index.tsx`): parallel workers collide.
- A save that overwrites without a revision check.
- Silently dropping, or silently keeping, a slide file `order` does not list:
  either would surprise an agent that just edited `order`. It renders (so no
  slide vanishes unexplained) and is warned about by name (so no slide lingers
  unexplained).
- A CLI delete: archive only, same as the rail.

## Where it lives

`packages/server/src/deckstore.ts`, `fsutil.ts`, `routes-deck.ts`,
`checks.ts` (`FOLIO-ORD-001`), `packages/core/src/deck.ts` (`slideOrder`),
`warnings.ts`, `packages/cli/src/deckcmds.ts`, `slidecmds.ts`,
`overridecmd.ts` (the `slide` dispatcher), `python/folio_client/`.

## Checks

`e2e/workers.sh` (two workers create 15 slides each at once and patch all 30
in parallel: ids unique, all in the order, every patch lands, the log names
each worker), `e2e/slide-cli.mjs` (`rm`, `move --to/--after/--before`, `dup`,
`list`; a running server's manifest and warnings endpoints see each change
without a restart; a file left out of `order` still renders, appended last,
and is reported as `FOLIO-ORD-001` naming the fix), `packages/server/test/checks.test.ts`
(`FOLIO-ORD-001` fires for an unlisted file and not for a listed one).
