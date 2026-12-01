# Comments: reviews, where the agent speaks first

## Demand

- "edit folio to add a review mode, which the right panel becomes reviews
  each agent gives, which acts like comments but this time agents speak
  first, and users can click and go to relevant pages. agent can, e.g. use @
  to cite pages which if user clicks will jump, and for review, all reviews
  are visible despite pages. it could use the same control board as
  comments, e.g. http://localhost:4320/inbox?from=f3711475&slide=s041"
  *(user, 2026-12-01)*
- Asked and answered the same day *(user, 2026-12-01)*:
  - Review is a third editor mode: the top-left switch reads Edit / View /
    Review. In Review the right panel shows every agent review of the whole
    deck, whatever slide is open; clicking a review or an @-cite jumps to
    that page.
  - On the board a review is a comment record with `kind: "review"` (no
    `kind` means an ordinary comment) and flows through the same columns and
    drag rules. A switch in the board's top bar picks Comments | Reviews |
    All, kept in the URL with the other filter keys.
  - The board column "Review" (a worker answered; the user's turn) is renamed
    "Your turn" everywhere, so the two words never collide
    (`board.md`).
- On a board screenshot, a review card read "reviewer-b Binding order ... on
  @s022 and ... after @s045.", then "review by reviewer-b [p. 2] [p. 6]",
  then an assignee chip "reviewer-b": the agent's name three times and raw
  `@sNNN` text. Asked: the message with each cite drawn inline as the same
  page chip the Reviews panel uses, the agent's name once, no separate chips
  line, chips linking to `/<token>/?slide=<id>&mode=review` *(coordinator for
  the user, 2026-12-01)*.

## Behaviour

### The record

- A review is an ordinary comment file (`comments/<cid>.json`) with
  `kind: "review"`. Everything a comment has, a review has: thread,
  followers, status, rank, screenshots, archive, search, `folio comment
  show`, `folio comment reply`. A record without `kind` is a comment.
- The first message is the agent's, so the record is the user's turn from the
  start: it lands in the board's **Your turn** column. The writing agent is
  its assignee and a follower, and the user follows it too, so it counts as
  unread until the user opens it. When the user replies the turn passes to
  the agent and the card moves to In progress (it has an assignee), as a
  claimed comment does; `folio watch` prints the reply as a `message` line,
  exactly as for a comment.
- **Anchor**: `--slide` when given; else the first slide the text cites;
  else the deck's first slide. **Region**: `--region x,y,w,h` when given,
  else the whole slide (the comment service's fallback for a null region).

### Page cites

- In a review's text `@<slide id>` cites a page, e.g. `@s012`. A cite is
  `@` at the start of the text or after a character that is not a letter,
  digit or `_` (so `a@b.com` is no cite), followed by a slide id; it
  ends at the first character that is not a letter, digit, `_` or `-`.
- A token is a cite when the id is a slide of the deck. A token shaped like
  a slide id (`s` and digits) that is not in the deck is **unknown**; any
  other `@word` (`@agent`) is plain text.
- The page number is the slide's place in the deck's order, 1-based. The
  parser is pure (`parseCites`, `citeParts`, `reviewAnchor` in
  `packages/core/src/reviews.ts`).
- **Unknown cites are refused**: `folio review add` and
  `POST /<deck>/reviews` write nothing and say "unknown slide cites: @s099
  (the deck has s001..s012)". Cites in later replies are not checked (a
  slide may be removed later); an unknown one there renders as plain text.

### Agents

- `folio review add <deck> --worker W [--slide sNNN] [--region x,y,w,h]
  "text with @s012 cites"`; text `-` reads it from stdin. Through the running
  server when there is one (screenshots taken there), else written
  directly, screenshots pending (`folio comment reshoot <cid>` takes them
  later). Prints the id, anchor page and the cited pages.
- `folio review list <deck> [--json] [--all]`: the deck's open reviews (all
  with `--all`), grouped by agent, each with its anchor page, status, turn
  and cites.
- Reviews also show in `folio inbox` (marked `review`), `folio comments`,
  `folio comment show` and `folio comment search`. `folio inbox --kind
  comment|review|all` narrows it.
- MCP: `add_review` and `list_reviews` mirror the two verbs.

### Editor: the Review mode

- The mode switch at the top left reads **Edit / View / Review** (icon only
  below 768 px, as before). The mode is in the URL as `?mode=review` (and
  `?mode=view`; Edit has no key), so a board link opens it.
- In Review the canvas is read-only, exactly as in View.
- The right panel holds one list, **Reviews**, in place of its tabs: every
  open review of the deck, whatever slide is open, grouped by agent. A group
  header is the agent's name with its count. Each review is a card in the
  Comments tab's card style: its anchor page ("p. 12"), the agent's first
  message with each cite drawn as a small page chip ("p. 12", its tooltip the
  slide's title when it has one), the unread bell, and the hover Resolve.
- Clicking a card moves the editor to its anchor slide and opens it: the
  full chat with the input bar for the user's reply. Clicking a chip moves
  the editor to the cited slide without toggling the card. The card whose
  anchor is the open slide is marked (stronger hairline and a dot by its
  page).
- Entering Review opens the panel when it is shut.
- In Edit and View the Comments tab shows only comments: reviews stay out of
  it, its count, and the canvas.

### The board

- A segmented switch in the top bar, after the title, picks **Comments |
  Reviews | All** (default All). It is kept in the URL as `kind=comment` or
  `kind=review` (absent is All) and sent to `/api/inbox` with the rest of
  the filter; `filterInbox` applies it.
- A review card reads like a comment card: the author prefix (the agent's
  name, once), a quiet "review" marker that tells it apart under All, then
  the last message with each cite drawn inline as the page chip the Reviews
  panel uses ("p. 12"). A chip opens `/<token>/?slide=<id>&mode=review` in
  place; the rest of the card opens the chat as before. A review card shows
  no assignee chip (the assignee is its author) and no separate line of
  chips. The row's `cites` hold every cited page of the whole thread, so the
  last message's chips have their page numbers. The card's link opens `/<token>/?slide=<anchor>&mode=review
  &comment=<cid>`.
- The floating chat panel draws cites in every message as links to
  `/<token>/?slide=<id>&mode=review`.

## Never

- A separate store, column set or board for reviews: a review is a comment
  with a kind.
- A review written with a cite that names no slide of the deck.
- Reviews in the Edit/View Comments tab, or drawn on the canvas.
- A review card that names its agent more than once, prints `@sNNN` as raw
  text, or lists its cites on a line of their own (replaced 2026-12-01 by
  inline chips).
- Two board words for two things: the column is "Your turn", a review is a
  review.
- Review mode with editable slide text.

## Status

Built 2026-12-01.

## Where it lives

`packages/core/src/reviews.ts` (`parseCites`, `citeParts`,
`reviewAnchor`, `unknownCitesMessage`), `comments.ts` (`kind`),
`inbox.ts` (`kind` on rows and queries, `cites`);
`packages/server/src/comments/reviews.ts` (`createReview`, the
`/<deck>/reviews` routes); `packages/cli/src/reviewcmds.ts`;
`packages/mcp/src/` (`add_review`, `list_reviews`);
`packages/web/src/comments/ReviewsTab.tsx`, `CiteText.tsx`,
`packages/web/src/editor/chrome.tsx` (the switch);
`packages/web/src/inbox/KindSwitch.tsx`, `ReviewCite.tsx`.

## Checks

`packages/core/test/reviews.test.ts` (cites, unknown ids, page numbers,
anchor, parts); `packages/cli/test/reviewcmds.test.ts` (add with stdin,
refusal naming the unknown cite, list, inbox marks it the user's turn);
`e2e/reviews.mjs`: a seeded review opens under `?mode=review` on another
slide, the switch reads Review, the canvas is read-only, a cite chip moves
the editor to the cited slide and marks the card, pressing the card opens its
chat and the user's reply hands the turn to the agent (In progress), the
Comments tab in Edit leaves it out, the board's Reviews switch shows it alone
with its agent and chips (`kind=review` in the URL), the column reads Your
turn, the board chat links a cite to `?slide=<id>&mode=review`, and
`kind=comment` hides it.
