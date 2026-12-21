# Live: opening a deck fast

## Demand

- "also when I click into a deck is hella slow. downloading everything is not
  a top priority as it can stay background, but responsiveness is top
  prioritty" *(user, 2026-12-21, folio-desktop on a remote workspace through
  an ssh tunnel)*
- Clicking a deck feels immediate: the first slide is drawn as early as the
  network allows; everything the first slide does not need waits until the
  deck is drawn and the page is idle; background copies never compete with
  the open.

## Behaviour

### What the open waits for, and what it does not

- The deck page's HTML names every font of the deck's pack as a preload
  (`<link rel="preload" as="font" crossorigin>`), so the fonts download beside
  the script instead of after it has run. The editor still waits for the pack
  fonts before it draws (`spec/slides/overflow.md`: lines are measured with the
  real fonts).
- The scene's page column mounts its slides only once the scene has a size.
  Before that every slide fitted into the window at a near-zero scale, so the
  open fetched every slide of the deck and every figure on them (42 slides and
  ~20 MB of pictures for a 50-slide deck) only to throw them away a frame later.
- These loads start only after the deck is drawn (pack fonts in, the current
  slide on screen, two frames painted) and the browser is idle, or 2 s after
  the draw at the latest: the deck's warnings (`/<deck8>/warnings`), the
  comments and their unread counts (`comments?archived=1`,
  `api/inbox?scope=<deck8>`), drafts, questionnaires, the workspace's unread
  count (`api/inbox?view=open`), the hook queue (`api/queue`) and the other
  packs of the Slide tab's template manager (`api/packs` and their fonts). The
  hook states (`/<deck8>/hooks`) are not deferred: the first slide's figures
  need them. A page other than a deck (the board) never waits.
- The Slide tab's layout previews are drawn only when they scroll into the
  panel's view; a preview out of view is an empty card of the same size.
- The rail's thumbnails are drawn two frames after the editor mounts, so the
  first paint carries the current slide alone. A thumbnail never reads its
  rendered lines: only a slide that reports a measurement does.
- `GET /<deck8>/warnings` recomputes the deck's warnings as before, but yields
  to other requests between slides, so the fonts, slides and figures of the
  open are served while it runs. `GET /api/inbox?scope=<deck8>` reads only
  that deck's comments and drafts.

### HTTP caching

- Every file the server sends (pack fonts and images, deck figures and files,
  hook figures, comment screenshots, the web app's assets) carries a validator
  (`ETag` from size and modification time). A request whose `If-None-Match`
  matches gets `304 Not Modified` and no body, so reopening a deck costs one
  round trip per file instead of downloading its fonts and pictures again.
  Files that were `no-cache` stay `no-cache`: a changed file is still seen at
  once.

### The deck list's counts

- `GET /api/decks` keeps every field (`slides`, `openComments`, `warnings`).
  The counts of each deck are kept in memory and computed again only for a
  deck that changed: any event the server publishes for it (slide, order,
  warnings, comment, hook, file, pack, vocabulary, resync), any file under its
  folder seen by the workspace watcher, a reload of the packs, or a remount.
  A deck that is missing from the cache is computed before the reply, one
  slide per event-loop turn so other requests are served meanwhile; two
  requests for the same deck share one computation. A row older than ten
  minutes is served as it is and computed again in the background, for changes
  no watcher sees (a CLI acknowledgement in a deck no browser has open).
- Before: each `GET /api/decks` recomputed and rewrote every slide's warnings
  file of every deck: 4.0 s for the user's 50 decks (2,719 slides) on the
  host, 44 s on Windows, blocking every other request of every tab meanwhile.

### folio-desktop's offline copy

- The desktop shell keeps an offline copy of each remote deck the user opens.
  The copy waits until the deck has been on screen for 20 s (and the page is
  still showing that deck), then runs on the host at the lowest CPU and disk
  priority (`nice -n 19`, `ionice -c 3` where the host has it) and downloads
  with `scp -l 16000` (16 Mbit/s), so it never competes with the open or with
  moving through slides.

## Never

- Drawing the editor before the pack fonts load (a measurement taken with a
  fallback font would raise false overflow warnings).
- Polling `GET /api/decks` to refresh counts on the server's side, or a second
  copy of the warning rules for the counts: the cache holds what
  `deckSummary` returned.
- Making pack fonts or deck figures `immutable`: a pack or figure edited in
  place must show at once.

## Status

- The offline copy still exports the whole deck folder (figures, scripts,
  data, exports) each time its 10-minute freshness lapses; a deck of tens of
  GB is copied in full. Not changed here.

## Where it lives

`packages/server/src/deckstats.ts` (the counts cache), `packages/server/src/app.ts`
(invalidation), `packages/server/src/server.ts` (`/api/decks`, font preloads),
`packages/server/src/httpkit.ts` (`sendFile` validators),
`packages/server/src/checks.ts` (`deckWarningsAsync`),
`packages/server/src/comments/routes.ts` (`inboxRows` scope),
`packages/web/src/editor/openGate.ts` (the wait for the drawn deck),
`packages/web/src/editor/Scene.tsx`, `packages/web/src/editor/LayoutCards.tsx`;
folio-desktop `inject/desktop.js` (`saveOffline`) and `src-tauri/src/offline.rs`.

## Checks

- `packages/server/test/deckstats.test.ts`: a row computed once and served
  from the cache; recomputed after an event, a file under the deck, a pack
  reload and a remount; an old row refreshed in the background.
- `packages/server/test/sendfile.test.ts`: `ETag` on a file, `304` on a
  matching `If-None-Match`, `200` after the file changes.
- `e2e/deck-open.mjs`: a deck opened on a slow network (25 ms, 8 MB/s) fetches
  only the slides near the view, defers the listed loads until the first slide
  is drawn, and reopening gets `304` for the pack fonts.
