# The landing page

## Demand

- The page at `/` lists every deck the server holds, links to the inbox and
  carries the theme control *(from code)*.
- Marked-up screenshot, red strokes over each row's "N slides", "N open" and
  "N warnings": remove them; keep the title and the `/token/` address
  *(user, 2026-10-13)*.
- A "New deck" button next to the Inbox button that asks for a title and a
  template pack and makes the deck the way `folio init-deck` does, then opens
  it *(user, 2026-10-13)*.
- "add search, rank by name or edited time" *(user, 2026-10-13)*.
- "in the home, listign project folder and inside a folder the deck list, learn how paper bank does it: show one icon, which list different ways to rank the item" *(user, 2026-12-23)*. Chosen with the user the same day: Last edited, Last opened, Date created and Name; the server records the two new dates.
- Screenshot circling the empty space just left of a row's `/token/`: "when
  hover, add a archive button here, which then makes it invisible" *(user,
  2026-10-13)*.
- "make the deck home page auto update to show new deck" *(user, 2026-10-13)*.
- "I think its a bug, we need a refresh button in the folders and there
  needs to be background fetches. also, folder items need to cache to avoid
  loading time." "the app need to show all existing deck in real time"
  *(user, 2026-12-21)*. Chosen with the user the same day: a stream
  watchdog (`spec/live/streams.md`), a read every 30 s while the page is
  shown and on coming back to it, a per-server cache shown at once, and a
  refresh button in the folder header.
- A pack change on 2026-12-13 re-pinned 37 decks and every one showed as edited that day: "change the rule so that what gets monitored is only the content rather than the template" *(user, 2026-12-14)*.

## Behaviour

- **Header**: the name `folio` on the left; on the right, in this order, New
  deck (outline, small, lucide `Plus`), Inbox (outline, small, lucide
  `Inbox`, with the unread count) and the theme control.
- **Deck rows**: one per deck, its title and its address `/<deck8>/` in mono,
  nothing else. The row links to the deck's editor.
- **Archive**: on hover of a row, or keyboard focus inside it, a small ghost
  icon button (lucide `Archive`, 14 px icon in a 28 px target, tooltip
  "Archive", accessible name "Archive <title>") appears just left of the
  token. Clicking it archives the deck and its row leaves the list at once;
  the click never follows the row's link. Archiving never deletes or moves
  anything: `deck.json` gains `"archived": true` and `"archivedAt"` (ISO
  8601), and the deck's write log records `archive-deck`.
  - Why a flag and not a move to `decks/.archive/`: the deck keeps its folder,
    its token, its comments and hook state, so links, agents' paths and the
    inbox keep working, and bringing it back is flipping one field.
  - An archived deck stays mounted: its address `/<deck8>/` still opens the
    editor, and its comments stay on the board. Only the landing list hides
    it.
- **Archived (N)**: a quiet ghost button at the end of the search and sort
  row, shown while any deck is archived, toggles (`aria-pressed`) the list to
  the archived decks only, titles in the muted ink. Their rows carry
  **Unarchive** (lucide `ArchiveRestore`, accessible name "Unarchive
  <title>") in the same place; it takes `archived` and `archivedAt` out of
  `deck.json`. When the last archived deck is brought back the toggle turns
  off and disappears. Search and sort apply to either list. With every deck
  archived, the main list reads "Every deck is archived."
- **Routes and CLI**: `POST /api/decks/<deck8>/archive` and
  `/unarchive` (404 for an unknown token). `GET /api/decks` omits archived
  decks unless `?archived=1`, and each row carries `archived`. It re-reads
  every `deck.json` per request, so a deck archived from the CLI drops out of
  the running server's list without a restart. `folio deck archive <deck>`
  and `folio deck unarchive <deck>` call the same `DeckStore.setArchived` the
  route does.
- **Search and sort**: one row between the header and the list, shown when
  the workspace has any deck:
  - a search field (lucide `Search` inside it, placeholder "Search by title
    or token", accessible name "Search decks") narrows the rows as it is
    typed to the decks whose title or token contains the text, ignoring
    case; slashes around a pasted `/<deck8>/` are ignored. With no match the
    list is replaced by "No deck matches <text>.";
  - **Sort** *(2026-12-23)*: one icon button (lucide `ArrowDownUp`, tooltip
    "Sort", accessible name "Sort: <ranking>, <direction>") opens a menu:
    Last edited, Last opened, Date created, Name, a line, then the two
    directions, the chosen ones ticked: Newest first / Oldest first for a
    date, A to Z / Z to A for a name (case ignored, numbers in numeric
    order). Another ranking starts in its first direction. The design is
    paperbank's (`web/src/library/SortMenu.tsx`). It replaces the
    Edited / Name segmented control.
  - Folders and decks follow the same order, folders still above decks. A
    folder's date is the newest among the decks it shows. A row with no date
    (a deck never opened, an empty folder) comes last in both directions;
    equal dates stay in name order.
  - The choice is kept in `localStorage` under `folio-landing-sort` as
    `{by, reverse}`, read and written inside try/catch; the bare `edited` or
    `name` of older versions is still read. The default is Last edited,
    newest first.
  - `createdAt` in `GET /api/decks` is the birth time of the deck's folder,
    or the last edit when that is older (a copied or cloned folder is born
    after its files were written). Nothing is written for it.
  - `openedAt` is when an editor tab last started showing the deck, or null:
    a tab's viewing report (`spec/live/viewing.md`) that is visible and new,
    was hidden, or showed another deck. It is kept in the deck's
    `.folio/opened.json` and announced as `deck.changed`. Reading the page
    without a tab (exports, shots, agents) does not count.
  - A deck's edited time is `editedAt` in `GET /api/decks`, ISO 8601,
    computed by the server as the newest modification time of the deck's
    `deck.json` and `slides/*.json` (`DeckStore.editedAt`). Only content
    counts: a re-pin after a pack version bump rewrites `deck.json` but keeps
    its modification time (`spec/slides/pack-tools.md`), so it does not move
    the deck in the Edited order.
- **New deck** opens a popover under the button (not a modal), holding:
  - **Title**, a one-line field, focused on open;
  - **Template**, one radio row per pack the server can give a deck: every
    pack loaded from the workspace's `templates/`, then every built-in pack
    the workspace has not installed, each as `name@version`. The default is
    `plain@1`, the pack `folio init-deck` uses without `--template`;
  - Cancel and Create. Create is disabled until the title has text.
- **Create** posts `POST /api/decks` with `{ title, template }`. The server
  calls the same function as `folio init-deck` (`createDeck` in
  `packages/server/src/newdeck.ts`): a built-in pack the workspace lacks is
  copied into `templates/` first, then `decks/<slug>/deck.json` is written,
  where the slug is the title in lower case with every run of characters
  other than letters and digits made one hyphen (`Group meeting` gives
  `decks/group-meeting`). The deck is mounted on the running server at once,
  without a restart, and the page goes to its editor at `/<deck8>/`.
- **Refusals** are shown in the popover in the danger colour and nothing is
  written:
  - 409 when `decks/<slug>` already exists, naming it: `decks/group-meeting
    already exists; choose another title.`;
  - 400 when the title has no letter or digit;
  - 422 when the pack is neither installed nor built in, naming the installed
    and built-in packs (the same refusal `folio init-deck` gives).
- `GET /api/deck-templates` returns `{ templates, default }` for the popover.
  `GET /api/decks` still carries each deck's slide count, open comments and
  warnings for agents and scripts; the page no longer shows them. The
  counts are cached per deck and recomputed only for a deck that changed
  (`spec/live/deck-open.md`).
- **Live list**: the page updates itself, with no reload, when a deck appears (made by `folio init-deck`, the New deck button in any
  tab, or a folder an agent writes into `decks/`), disappears (its
  `deck.json` gone), is archived or unarchived, is retitled, or is edited
  (its place in the Edited order moves). The search text, the sort, the
  Archived toggle and the scroll position stay; rows change in place.
  - The server keeps one watcher over `decks/` (folders, each `deck.json`,
    and `slides/*.json`; hidden folders such as `.archive/` and `.folio/`
    are ignored). Changes to one folder settle for 100 ms, then the folder is
    rescanned: a new `deck.json` is mounted on the running server (no
    restart), a vanished one unmounted, a known one re-read.
  - Each rescan publishes one event on the existing event stream, under the
    workspace channel (stream key `workspace`, subscribed as
    `/events?decks=workspace`, beside any deck tokens the same browser
    follows): `deck.added` and `deck.changed` carry the deck's light row
    (`token`, `title`, `template`, `dir`, `archived`, `editedAt`, `createdAt`,
    `openedAt`), and
    `deck.removed` carries `token` and `dir`. The inbox's every-deck stream
    receives them too and ignores them.
  - The page reads `GET /api/decks?archived=1` and `GET /api/folders`
    together (one read), then applies each event to its list: added or
    changed replaces the deck's row or adds it, removed takes it out. Every
    (re)connection of the stream, and a `resync`, reads the list again, so
    nothing made while the stream was down is missed.
  - **Background read** *(2026-12-21)*: the list is also read every 30 s
    while the page is visible, and at once when the window comes back
    (`visibilitychange` to visible, `focus`, `pageshow`, `online`). Only one
    read is in flight at a time: a timer tick or a return to the window
    while a read is running is dropped (`GET /api/decks` can take seconds
    on a large workspace). An event that arrives while a read is in flight
    is applied at once and applied again on top of the read's answer, so an
    answer taken before the event never undoes it. An answer that lands
    after the page has left is ignored.
  - **Cache** *(2026-12-21)*: the last list and folder names are kept in
    `localStorage` under `folio-landing-decks:<origin><root>`, one entry per
    server, rewritten whenever the list changes. On load the cached list is
    shown at once (no "Reading the workspace") and replaced by the first
    read. Storage is read and written inside try/catch; a blocked, full or
    malformed store is the same as no cache.
  - **Refresh** *(2026-12-21)*: the folder header (the address bar above
    the list, so at the top level and inside every folder) ends with a
    quiet ghost icon button (lucide `RefreshCw`, 14 px icon in a 28 px
    target, muted ink, ink on hover, tooltip "Refresh", accessible name
    "Refresh the deck list"). One click reads the whole list once; while
    that read runs the icon turns (`animate-spin`, still under
    `prefers-reduced-motion`) and the button is `aria-busy`. A click while
    a background read runs waits for it and then reads once more.

## Never

- Slide, comment or warning counts on the landing rows (removed 2026-10-13).
- A second copy of the deck-making logic in the server: the CLI and the route
  share `createDeck`.
- Overwriting or reusing an existing deck folder from the New deck form.
- Deleting a deck, from the page or the CLI; archive is the only way out of
  the list.
- A second event channel beside the stream the editor and the inbox
  already use. (Polling `/api/decks` was also refused until 2026-12-21; the
  user then asked for background reads, since the stream alone left the
  list stale when it stalled.)
- Requests that stack: a timer, a focus or a click never starts a second
  read while one is in flight.

## Where it lives

`packages/web/src/landing/Landing.tsx`, `packages/web/src/landing/DeckRows.tsx`,
`packages/web/src/landing/SortMenu.tsx`, `packages/web/src/landing/deckSort.ts`,
`packages/server/src/deckdates.ts` (`createdAt`, `openedAt`),
`packages/web/src/landing/liveDecks.ts`, `packages/web/src/landing/deckEvents.ts`,
`packages/web/src/landing/deckSync.ts` (one read at a time, events over
reads), `packages/web/src/landing/syncTriggers.ts` (the 30 s timer and the
window events), `packages/web/src/landing/deckCache.ts`,
`packages/server/src/deckwatch.ts` (the `decks/` watcher and the workspace
channel), `packages/server/src/workspace.ts` (`unmount`),
`packages/web/src/landing/NewDeck.tsx`,
`packages/server/src/newdeck.ts`, `packages/server/src/deckstore.ts`
(`editedAt`), `packages/server/src/server.ts` (`/api/decks`),
`packages/cli/src/deckcmds.ts` (`initDeckCommand`, `archiveDeckCommand`),
`packages/core/src/deck.ts` (`archived`, `archivedAt` in the deck schema).

## Checks

- `packages/web/test/deckSort.test.ts`: the four rankings both ways, undated rows last, a folder dated by its newest deck, the kept choice read back; `packages/server/test/deckdates.test.ts`: both dates, and that only a tab showing the deck moves `openedAt`.
- `packages/server/test/newdeck.test.ts`: create under the slug with the pack
  installed and the deck mounted; a duplicate title refused by name; an empty
  title and an unknown pack refused; `editedAt` is the newest of `deck.json`
  and the slide files, other files ignored; `setArchived` writes and removes
  the two fields and leaves the rest of `deck.json` byte for byte; the
  archive and unarchive routes, `/api/decks` with and without `?archived=1`,
  a 404 for an unknown token, and a deck archived by another writer dropping
  out of the list.
- `e2e/new-deck.mjs`: rows without counts; the template list with plain@1
  chosen; Create lands in the new deck's editor; a duplicate refused in the
  popover; Edited order by default, Name order, the sort kept across a
  reload; search by title in any case, by token, and the no-match line;
  Archive shown on hover, the row hidden without leaving `/`, hidden after a
  reload and counted in Archived (1), Unarchive restoring it; `folio deck
  archive` and `unarchive` against the running server; with the page open
  and searched, a deck made by `folio init-deck` appearing at the top, a
  slide added by `folio new` moving its deck to the top of Edited, and a deck
  archived by the CLI leaving the list, with the search text kept and no
  reload.
- `packages/server/test/deckwatch.test.ts`: over a real
  `/events?decks=workspace` stream, a deck folder written by another process
  is mounted and announced (`deck.added`), its archive and a slide edit come
  as `deck.changed`, moving the folder away unmounts it (`deck.removed`);
  hidden folders and other files announce nothing.
- `packages/web/test/deckEvents.test.ts`: how each event changes the list.
- `e2e/deck-list-live.mjs`: with the page's EventSource replaced by one
  that never delivers, a deck made by `folio init-deck` is absent until one
  click on Refresh (the button `aria-busy` while its read runs), another
  shows when the window regains focus, and a reload with the read held back
  3 s shows the cached list at once.
- `packages/web/test/deckSync.test.ts`: one read in flight, a click queued
  behind a background read, events applied over an older answer, a late
  answer ignored after stop; the timer reads only while visible and the
  window events read at once; the cache round trip, its per-server key and
  a throwing or malformed store.
