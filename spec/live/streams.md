# Live: the event stream

## Demand

- See edits in real time; optimise opening, syncing and streaming many decks
  at once. *(user, 2026-10-12)*
- "refresh of the viewpoint is a bit laggy and deserves improvement. sometimes
  I refresh the page to see updates." *(user, Windows, 2026-10-14)* While
  agents write slides with the CLI, a script re-renders a figure under the
  same file name and a pack file is edited by hand, each change is to appear
  in the open editor within about a second, without a reload and without the
  view jumping (current slide, zoom, scroll, selection and the text being
  typed stay).
- "check why folio deck alf folder dont see the new deck created today?",
  then "the app need to show all existing deck in real time" *(user,
  2026-12-21)*. The deck `decks/alf/co2-arrangement` was made on the
  cluster at 14:33; the server announced it, but the desktop window behind
  an `ssh -L` forward showed it only after a restart: its stream had
  stalled with no error, and nothing in the browser noticed.

## Behaviour

- One browser holds **one** Server-Sent Events stream whatever the number of
  tabs and decks: a SharedWorker owns it; where there is none, one tab elected
  with Web Locks owns it and relays over a BroadcastChannel; a stream per tab
  is the last fallback. Tabs subscribe and unsubscribe to deck tokens.
- An edit travels as `{deck, slide, rev, baseRev, patch}`, not the whole slide;
  a tab whose revision does not match fetches that one slide.
- **Events** (edits, comments, warnings, hook results) are never dropped or
  merged. **Readings** (drawing states, draft saves, presence) keep only the
  last per key. A subscriber's backlog is 64; if events alone overflow it, the
  deck gets one `resync` and the tab refetches the manifest and the changed
  slides.
- Every event carries a per-deck sequence number in the SSE id, with the
  server's epoch. A reconnect resumes from `Last-Event-ID` out of a 512-event
  ring per deck; a gap or a restarted server gives `resync`. Heartbeat every
  15 s.
- **A stalled stream is noticed** *(2026-12-21)*. A browser cannot see SSE
  comment lines, so each heartbeat is a comment (`: heartbeat <ms>`) and a
  named `ping` event with an empty `data:` field in the same frame; it has
  no `id`, so the cursor does not move. Readers that parse raw frames (the
  CLI's `watch` and `ask`, `folio_client`) look for `data: ` with a space
  and skip it. The `hello` greeting names the interval
  (`{ cursor, heartbeatMs }`). The browser's stream (`StreamCore`) arms a
  watchdog only when `hello` names an interval: if nothing (a message, a
  `ping`, a `hello`) arrives for twice the interval (30 s), it reports the
  stream down, closes the EventSource and opens a new one with its cursor,
  so the server replays what was missed or sends `resync`, and every
  listener of the connection status reads again. An EventSource the
  browser has given up on (`readyState` CLOSED, e.g. a proxy answered with
  an error) is reopened by the same path after 2 s, doubling to 30 s, and
  back to 2 s once a connection opens. A server that does not name an
  interval is never timed out.
- The first connection resumes too. A deck page's bootstrap carries the
  stream cursor taken before its slides were read (`cursor`), and the stream
  starts from it, so a slide written between the page load and the stream's
  connection (a second or more with the SharedWorker starting) is replayed,
  not lost.
- A page drawn in place (the board opening a deck, no reload) keeps the tab's
  stream; the tab keeps its last 512 messages, and the deck replays those
  after its bootstrap's cursor, or takes a `resync` when they no longer reach
  back or the stream dropped since *(2026-10-13)*.
- A deck's browser-facing file watcher starts with its first subscriber and
  stops after a minute without one. A browser whose one stream carries every
  deck (any tab with the board or the follow bell, which the editor always
  has) names its open decks (`/inbox/events?watch=<deck8>,...`), and those
  decks' watchers run as for a deck subscriber *(2026-10-14)*: without it the
  editor never had its deck's watcher, so figures, table files, `deck.json`
  order changes and comments written to disk never reached it. Slide files of every deck are also watched
  by the hook service, so a worker's edit is drawn and checked with nobody
  looking.
- Figures are served by content hash with `immutable` caching.
- **Every file change reaches the open editor, settled** *(2026-10-14)*. The
  deck watcher, the hook service's slide watcher, the workspace watcher and
  the pack watcher read every path with forward slashes, so a write on
  Windows (where the watcher reports `C:\...\slides\s001.json`) is a slide
  change, not an unknown file. Before a change is published its file is read
  whole: a PNG ends with its `IEND` chunk, a JPEG with its end marker, a JSON
  file parses; a file still being written is read again every 25 ms (up to
  2 s), so a half-written file is never published. A file that has gone is
  published as gone only after it stays missing for 250 ms: an atomic replace
  that NTFS reports as unlink then add is one change, and a slide never
  leaves the rail for it. A file that has not been written is published at
  once, with no fixed debounce.
- **A replaced figure redraws** *(2026-10-14)*. A `file` event carries the
  file's content version (`v`, the first 16 hex of its sha1). The editor
  keeps the last version of each deck file and every figure, table file and
  thumbnail built from a deck path asks for `files/<path>?v=<version>`, so an
  image overwritten under the same name gets a new address and the old copy
  in the browser's cache can never answer for it. The server sends a
  versioned file `immutable` only when its bytes still have that version,
  otherwise `no-cache`, as is every unversioned file.
- chokidar drops a `change` that follows another on the same path within
  50 ms and never sends it later, so every event's file is read once more
  60 ms after it: the last of two quick writes is never lost.
- **On Windows and macOS every folder or file made, changed or removed under a
  watched tree is seen** *(from code, 2026-12-28)*. There a tree
  has one recursive watch on its root, so a new folder opens no further watch.
  Beside its events the tree is compared with the disk every ~1 s, and 60 ms
  after a burst of events settles: a new, changed or removed path whose event
  the OS dropped is reported within about a second (a removal within two, once
  it has been absent for 250 ms). About 6 ms per comparison for 1,240 paths on
  an M1. A deck folder made by the CLI is in the deck list in about 120 ms.
- Why macOS needs both: libuv serves every folder watch of the process from one
  FSEvents stream that delivers events up to 50 ms late, and replaces it with
  one starting from "now" whenever a folder watch opens or closes
  ([`uv__fsevents_reschedule` and `uv__fsevents_create_stream` in libuv
  1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/unix/fsevents.c);
  [`kFSEventStreamEventIdSinceNow`](https://developer.apple.com/documentation/coreservices/kfseventstreameventidsincenow)).
  Events still waiting in the old stream are lost, whichever tree they belong
  to. The first deck of a workspace installs the `plain` pack just before the
  deck folder is written; chokidar opened a watch on each new pack folder, and
  the deck was never mounted in 15 of 20 runs. One watch per tree removes that
  case; the comparison covers the watches that still open and close (a deck
  opened in a browser).
- A folder reached through a symbolic link is outside the recursive watch, so
  what changes in it is seen by the comparison, within about a second. A deck
  opened in a browser is watched at its real folder and stays immediate.
- **Edits keep arriving when the system runs out of file watches**
  *(user, 2026-10-28: "when ever vs code shows this folio stop to update",
  VS Code's "Unable to watch for file changes")*. On Linux every watched
  folder takes one inotify watch from a budget shared by all of the user's
  programs; an editor watching a whole home folder can take it all, and
  chokidar then reports `ENOSPC` and sees nothing more. On such an error the
  server's watcher is replaced by a polling one over the same tree (stat every
  1 s, no watch handles), keeps its listeners, and prints one line on stderr.
  On Windows and macOS (`EMFILE`) the ~1 s comparison goes on without the
  recursive watch, prints the same kind of line, and opens the watch again
  once it can. Other watcher errors never crash the
  server.
- A pack file edited by hand reloads the pack 150 ms after its last settled
  write and tells each deck that uses it; the editor fetches the pack and
  redraws in place.
- **Snapshots** *(user, 2026-12-24: "more serious problem, its really not syncing in real time", "the method fps games communicate so that its like real continuous request and response")*. The stream pushes each change once; beside it an open editor asks every second, while it is shown, what the deck is now (`GET /<deck8>/manifest`: every slide's revision and the order) and moves to it, and every other second asks for the pictures of the slides drawn with their ETag (304 when unchanged). A message lost, merged into a `resync` or mishandled is so put right within about a second. An answer overtaken by a change of the page's own meanwhile is dropped. This is state synchronisation beside events, as networked games do it (`packages/web/src/editor/stateSync.ts`).
- A slide that changes again while it is being read is read again until it is at the manifest's revision. A `resync` also draws every picture from a new address, since which ones changed is not known.
- A stream the browser gave up on is reopened after 2 s, then every 4 s (*superseded*: up to 30 s).

## Never

- One EventSource per tab first: browsers allow 6 HTTP/1.1 connections per
  origin and an SSH forward cannot carry HTTP/2, so the seventh tab hangs.
- Polling for edits. (The ~1 s comparison above is a safety net beside the
  events, not how an edit normally arrives.)
- A watch per subfolder on macOS (chokidar): each new folder replaced the
  process's one FSEvents stream and lost what was written beside it (found
  2026-12-28 by `e2e/deck-list-live.mjs`).
- Trusting an open stream that has gone silent: a half-dead forward, a
  replaced port forward or a laptop waking from sleep kept the EventSource
  open with nothing arriving, and the deck list stayed stale until a
  restart (found 2026-12-21).
- A figure address that does not change when the file does: the browser kept
  the old picture until a reload (found 2026-10-14). A per-tab change counter
  in the address was worse, since `?v=1` of the next session met the
  `immutable` copy of the last one.
- Separator-bound path tests (`/slides/`, `split("/")`) on what a watcher
  reports: on Windows every CLI write went unseen until the next `folio new`
  forced a resync (found 2026-10-14).
- A stream whose first connection starts from "now": every write in the gap
  after the page read its slides was lost until a reload (found 2026-10-13
  by `e2e/tables.mjs`, failing about one run in three).

## Where it lives

`packages/server/src/hub.ts`, `watcher.ts`, `treewatch.ts` and
`watchfallback.ts` (one tree watcher per OS), `settle.ts` (settled changes and
content versions), `manifest.ts`, `routes-deck.ts` (versioned files),
`packages/web/src/stream/` (`core.ts`, `worker.ts`, `client.ts`),
`packages/core/src/stream.ts`.

## Checks

`e2e/multitab.mjs` (10 tabs, 2 decks, 1 stream; a CLI edit reaches every tab
in about 40 ms), `e2e/resume.mjs` (forward cut for 5 s while a worker edits;
the edit arrives, no reload), `e2e/flood.mjs` (1000 readings on one deck;
another deck's edits arrive in 4 to 10 ms), unit tests for `coalesce`,
`replayFrom` and cursors; `packages/web/test/streamWatchdog.test.ts` (a
silent stream is reopened with its cursor after twice the heartbeat, a
`ping` keeps it, no watchdog without `heartbeatMs`, a closed EventSource is
reopened with back-off); `packages/server/test/hubping.test.ts` (`hello`
names the interval; the heartbeat frame is a comment and an id-less `ping`
without a `data: ` line). `e2e/live-refresh.mjs` (a `folio patch` of the slide in view shows
within 1.5 s; a figure overwritten in place with another picture shows within
1.5 s; the current slide and the scroll are unchanged after both);
`packages/server/test/treewatch.test.ts` (with every raw event dropped, a new
folder, its files and its move are still reported; a file absent for less than
250 ms is not; a folder made while another tree takes up new folders is seen;
linked, unreadable and late-made folders); `e2e/deck-list-live.mjs` (a deck
made by the CLI is mounted); `packages/server/test/settle.test.ts` (whole-file checks, the unlink-then-add
replace is one change, a real removal is published, Windows paths).
