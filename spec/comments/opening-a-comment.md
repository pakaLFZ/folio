# Comments: opening a comment where it was made

## Demand

- "in comment manager, when user clicks a comment, auto go to that page with
  the draft the user made, e.g. the drawing. design the whole thing pls"
  *(user, 2026-10-12)*

## Behaviour

- Every comment has one address, `/<deck8>/?slide=<id>&comment=<cid>`, printed
  by `folio comments` and the status table and used by the board.
- Opening it puts the editor on that slide in comment mode, draws the
  comment's region and sketch exactly as drawn, opens its thread in the
  Comments tab, marks it read, and dims the slide's other pins.
- **Then and now.** When the slide has changed since the comment, a control
  above the toolbar steps from "Then" (the screenshot taken with the comment)
  through each reply that carried new screenshots to "Now" (the live slide).
- **Drafts.** A comment being written is saved about a second after each
  change to `.folio/drafts/<user>/`, never to `comments/`, so agents never see
  it. The board's Drafts toggle lists them; opening one restores its slide,
  region, sketch, text and uploads. Send files it as a comment; Discard moves
  it to the drafts archive.
- **From the board and back.** Opened from the board, the editor shows "Inbox"
  (back, with the filter kept) and Previous and Next through the same filtered
  list, across decks.
- **Orphans.** A comment whose slot is gone still draws at its pt position and
  says which slot went; one whose slide was archived says so.

## Status

- The design asked that an archived slide open read-only from the archive; the
  editor says the slide was archived but does not open the archived copy.

## Where it lives

`packages/web/src/comments/useComments.ts` (focus, drafts), `Sketch.tsx`,
`CommentToolbar.tsx`, `packages/web/src/inbox/InboxWalk.tsx`, `inboxData.ts`
(`rowLink`), `packages/core/src/comments.ts` (`commentLink`, `revisionSteps`,
`marksBounds`).

## Checks

`e2e/inbox.mjs`: a card opens its slide in comment mode with the thread and
the way back; opening marks it read; a changed slide offers Then, which draws
the earlier screenshot; a draft reopens with its text and region.
