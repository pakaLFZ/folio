# Comments: the inbox as a task board

## Demand

- "consider also add centralized comment management system for user."
  *(user, 2026-10-12)*
- "can u design it so that its like an industry task trackpad, with held,
  done, queue, and queue can adjust priority with dragging. so its like
  multiple column." *(user, 2026-10-12)*
- The slot-list line on every board card ("note", "fig:a", "title, subtitle,
  note, label:a, fig:a, caption") struck through in red, which marks a
  removal: a card shows no slot list. *(user, 2026-10-12)*
- "add a setting button here, and in there we can hide the done column"
  *(user, 2026-10-12)*

## Behaviour

- `/inbox` shows every comment of every deck as cards in five columns, left to
  right:
  - **Queue**: open, the agent's turn, unclaimed; in priority order, top first.
  - **In progress**: claimed by a worker (`assignee`), the agent's turn.
  - **Review**: a worker replied last or marked it answered; the user's turn.
  - **Held**: parked by the user; agents must not work on it, and it raises no
    "awaits a reply" note.
  - **Done**: resolved and archived (the newest 30 shown, the rest on request).
- A card shows, top to bottom, the region's screenshot; deck, slide and age
  on one line, with an unread dot (followed comments only); the last message
  and its author; the assignee, and "orphaned" when its slot or slide is
  gone. The message sits directly under the deck line. The comment's slots
  stay in its record, for the slot filter, the search and agents.
- **Dragging** a card within Queue sets its priority; the moved comment takes
  the midpoint of its new neighbours' ranks, so only its own file is written.
  Dragging between columns: to Held parks it, to Queue releases it (and clears
  the assignee), to Done resolves it, out of Done reopens it. In progress and
  Review are entered by agents' actions. A line shows where a card will land.
- Every move has buttons on the card (up, down, hold or release, resolve) that
  appear on hover or keyboard focus and always on touch screens.
- Filters: search over messages and slots, deck, slot role, author,
  Following; Drafts open from a toggle above the board. The filter lives in
  the URL.
- Columns are equal on a desktop and scroll one by one on a phone.
- **Board settings**: an icon button ("Board settings") at the far right of
  the top bar opens a small glass popover, operable by keyboard and closed by
  Esc or a click outside. It holds a list of rows, each a label and a control;
  a later setting is one more row. The first row is "Show Done column", on by
  default.
- With Done hidden, the other four columns share the width; counts, drags
  between them and the card buttons work as before. Done comments still exist
  and still match a search: while a search is typed, a line above the board
  says how many matches sit in the hidden Done column, with a "Show Done"
  button that turns the column back on.
- The choice is kept per browser (`localStorage`, shown if it cannot be read)
  and in the URL as `done=hidden`, which travels with the rest of the filter
  into the editor and back; an address that says `done=hidden` wins over the
  browser's choice.
- **Agents**: `folio comment next --worker W` claims the top Queue card and
  prints it (parallel workers take different cards); `folio inbox [--status
  queue|progress|review|held|done|open] [--json]` lists the board; `folio
  comments` lists a deck in queue order. Agents never see the user's drafts.

## Never

- A single list sorted by date as the inbox (the first design, replaced the
  same day by the board).
- A shared order file: the order is a rank on each comment.
- The slot list on a board card.
- A hidden Done column that silently swallows search matches; a hidden column
  left as an empty gap; board settings in a modal dialog.

## Where it lives

`packages/core/src/inbox.ts` (`viewOf`, `boardOrder`, `filterInbox`),
`comments.ts` (`rankBetween`), `packages/server/src/comments/service.ts`
(`move`, `claimNext`), `routes.ts` (`/api/inbox/*`),
`packages/web/src/inbox/` (`InboxPage.tsx`, `BoardCard.tsx`, `inboxData.ts`,
`BoardSettings.tsx`), `packages/web/src/ui/settings.tsx` (`SettingsList`,
`Toggle`).

## Checks

`e2e/board.mjs`: dragging reorders the queue; `folio comment next` claims the
top card and it moves to In progress; a held card raises no note and agents
skip it; dragging back releases it; dragging to Done archives it; no card
renders its comment's slot list; the settings button opens its popover; turning "Show Done column" off removes
Done while the other four stay, the choice survives a reload, and turning it
on brings Done back with its count.
`e2e/inbox.mjs`: two decks on one board, unread dot, `folio inbox --json`
matches the page, bulk resolve.
