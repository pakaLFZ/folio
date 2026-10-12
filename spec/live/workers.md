# Live: agents writing in parallel

## Demand

- A **multi-worker workflow**: several agents build different slides in
  parallel. Many writers on one slide is not needed. *(user)*
- Editing must be fast. *(user)*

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
- `folio show` prints a slide with its revision; `folio prompt` prints the
  pack's agent instructions; `folio status` and `folio check` report.

## Never

- One file per deck (open-slide's `index.tsx`): parallel workers collide.
- A save that overwrites without a revision check.

## Where it lives

`packages/server/src/deckstore.ts`, `fsutil.ts`, `routes-deck.ts`,
`packages/cli/src/deckcmds.ts`, `python/folio_client/`.

## Checks

`e2e/workers.sh` (two workers create 15 slides each at once and patch all 30
in parallel: ids unique, all in the order, every patch lands, the log names
each worker).
