# Live: the event stream

## Demand

- See edits in real time; optimise opening, syncing and streaming many decks
  at once. *(user, 2026-10-12)*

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
  stops after a minute without one. Slide files of every deck are also watched
  by the hook service, so a worker's edit is drawn and checked with nobody
  looking.
- Figures are served by content hash with `immutable` caching.

## Never

- One EventSource per tab first: browsers allow 6 HTTP/1.1 connections per
  origin and an SSH forward cannot carry HTTP/2, so the seventh tab hangs.
- Polling for edits.
- A stream whose first connection starts from "now": every write in the gap
  after the page read its slides was lost until a reload (found 2026-10-13
  by `e2e/tables.mjs`, failing about one run in three).

## Where it lives

`packages/server/src/hub.ts`, `watcher.ts`, `manifest.ts`,
`packages/web/src/stream/` (`core.ts`, `worker.ts`, `client.ts`),
`packages/core/src/stream.ts`.

## Checks

`e2e/multitab.mjs` (10 tabs, 2 decks, 1 stream; a CLI edit reaches every tab
in about 40 ms), `e2e/resume.mjs` (forward cut for 5 s while a worker edits;
the edit arrives, no reload), `e2e/flood.mjs` (1000 readings on one deck;
another deck's edits arrive in 4 to 10 ms), unit tests for `coalesce`,
`replayFrom` and cursors.
