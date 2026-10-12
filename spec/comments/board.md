# Comments: the inbox as a task board

## Demand

- "consider also add centralized comment management system for user."
  *(user, 2026-10-12)*
- "can u design it so that its like an industry task trackpad, with held,
  done, queue, and queue can adjust priority with dragging. so its like
  multiple column." *(user, 2026-10-12)*
- On a marked-up screenshot of the board's top bar: remove the Author input
  and the Following toggle; the "Every deck" and "Any slot" selects are
  native-looking and out of place, redesign them as chrome filter controls in
  cavitas's style: pill triggers that open a small glass menu, keyboard
  friendly, showing the active value with a clear way back to "all".
  *(user, 2026-10-12)*
- On opening the deck filter's native dropdown: "this is pure ugly. properly
  design and implement this" *(user, 2026-10-12)*
- On the "Any slot" filter, struck out: "remove this" *(user, 2026-10-12)*

## Behaviour

- `/inbox` shows every comment of every deck as cards in five columns, left to
  right:
  - **Queue**: open, the agent's turn, unclaimed; in priority order, top first.
  - **In progress**: claimed by a worker (`assignee`), the agent's turn.
  - **Review**: a worker replied last or marked it answered; the user's turn.
  - **Held**: parked by the user; agents must not work on it, and it raises no
    "awaits a reply" note.
  - **Done**: resolved and archived (the newest 30 shown, the rest on request).
- A card shows the region's screenshot, deck, slide, slots, the last message
  and its author, its age, an unread dot (followed comments only), the
  assignee, and "orphaned" when its slot or slide is gone.
- **Dragging** a card within Queue sets its priority; the moved comment takes
  the midpoint of its new neighbours' ranks, so only its own file is written.
  Dragging between columns: to Held parks it, to Queue releases it (and clears
  the assignee), to Done resolves it, out of Done reopens it. In progress and
  Review are entered by agents' actions. A line shows where a card will land.
- Every move has buttons on the card (up, down, hold or release, resolve) that
  appear on hover or keyboard focus and always on touch screens.
- The top bar holds, after the title: Search, the deck filter and Drafts,
  all 32 px high with one 8 px gap. Drafts open from a toggle above the
  board. The filter lives in the URL.
- The deck filter is the chrome's `Select`: a pill naming the current deck
  (or "Every deck") with a small chevron, its hairline darker while a deck is
  set. It opens a glass menu (16 px radius, hairline edge, soft lift) with a
  120 ms fade and scale, none under reduced motion, at least as wide as the
  pill. Rows are 13 px, 32 px high; the chosen row has a check, the
  highlighted row a faint ink fill. "Every deck" sits apart at the top and
  returns the board to every deck. Each row carries a mono count of the
  board's cards (under the current search) in that deck. Arrows, Home, End,
  typeahead and Enter work; Esc closes and returns focus to the pill.
  Picking filters exactly as the `deck` query key does.
- Columns are equal on a desktop and scroll one by one on a phone.
- **Agents**: `folio comment next --worker W` claims the top Queue card and
  prints it (parallel workers take different cards); `folio inbox [--status
  queue|progress|review|held|done|open] [--json]` lists the board; `folio
  comments` lists a deck in queue order. Agents never see the user's drafts.

## Never

- A single list sorted by date as the inbox (the first design, replaced the
  same day by the board).
- A shared order file: the order is a rank on each comment.
- An Author filter on the board (removed 2026-10-12; `folio inbox` and the
  API keep their own query).
- A Following filter on the board (removed 2026-10-12); a comment is still
  followed from its thread card.
- A slot filter ("Any slot") on the board (removed 2026-10-12); agents
  filter by slot with `folio comment search --slot`.
- A native `<select>` anywhere in the chrome: its OS list, blue highlight and
  system font are not the chrome.

## Where it lives

`packages/core/src/inbox.ts` (`viewOf`, `boardOrder`, `filterInbox`),
`comments.ts` (`rankBetween`), `packages/server/src/comments/service.ts`
(`move`, `claimNext`), `routes.ts` (`/api/inbox/*`),
`packages/web/src/inbox/` (`InboxPage.tsx`, `BoardCard.tsx`, `inboxData.ts`),
`packages/web/src/ui/select.tsx`.

## Checks

`e2e/board.mjs`: dragging reorders the queue; `folio comment next` claims the
top card and it moves to In progress; a held card raises no note and agents
skip it; dragging back releases it; dragging to Done archives it; no Author
input, Following toggle, slot filter or native `<select>` on the bar;
picking a deck from the keyboard shows only its cards; "Every deck"
restores the full count.
`e2e/inbox.mjs`: two decks on one board, unread dot, `folio inbox --json`
matches the page, bulk resolve.
