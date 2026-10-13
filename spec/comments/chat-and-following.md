# Comments: a tiny chat, followed by the user and by agents

## Demand

- "can u , for each comment, make it like followable so that agent can follow
  it and user can follow it as well, like having a tiny chat inside."
  *(user, 2026-10-12)*
- "red means remove (for simplicity) and input bar should be made a shared
  component and it should be one line unless content is multi line"
  *(user, 2026-10-12)*: struck through on the Comments tab were the hint line,
  the textarea's resize grip, the word "Attach", "or paste, or drop files", a
  thread's slot-list row and each message's author-and-time line. Following
  stays (asked for above), so the bell moves to the thread's header row.
  *(Superseded 2026-10-12: the header row and its bell are gone from the
  Comments tab, see below.)*
- "just make all the issues default show first msg. delete red part that I
  select" *(user, 2026-10-12)*, with the number circles and follow bells of
  the Comments tab struck out in red. Following stays on the board's chat
  panel.
- "can make resolve button an icon button on top left and only show when
  hover on that card and add better card border?" *(user, 2026-10-12)*
- A blue box around the "No comments on this slide." line: "add a input bar
  directly on top for new comment" *(user, 2026-10-12)*
- "right now I have to click the black text bubble to deselect it. make the
  interaction on the whole card. and click image dont trigger open image."
- "also shift + enter = next line, enter = send (for the send button"
  *(user, 2026-10-12)*
- On a screenshot of a closed card showing "dont use fog. no fog pls" with an
  unread reply from the agent (the top-right inbox icon badged 1), a blue
  circle at the card's top-left corner: "add a bell icon here (in the closed
  state) to show that there is a new response" *(user, 2026-10-13)*.

## Behaviour

- **One input bar** (`ui/InputBar.tsx`, `data-testid="input-bar"`) is where
  every message is typed: the new comment, a thread's reply in the Comments
  tab, and the board's chat panel. It is a single row with 6 px corners (`--radius-control`): a paperclip icon
  button (aria-label "Attach files") on the left, the text field, and Send on
  the right, the one filled button, disabled while the bar is empty. The field
  is one line tall when empty, grows a line at a time as the text wraps or
  breaks, up to six lines, then scrolls; cleared, it is one line again. Enter
  sends, Shift+Enter breaks the line. Attached files sit as small chips above
  the row, each with a remove button; paste and drop of files still attach.
  Send carries a `Tip` tooltip reading "Send (Enter) · Shift+Enter for a new
  line", with "Enter" and "Shift+Enter" in the tooltip's mono style; the
  paperclip's tooltip reads "Attach files".
- A message bubble carries no visible author or time line: the side says who
  wrote it (the user right, agents left) and hovering the bubble shows the
  author and the time as its title.
- An issue in the Comments tab is its first message as a bubble; selected,
  it adds the rest of the chat and the input bar (see
  `region-comments.md`). It has no header row, so no number, status or bell
  *(superseded 2026-10-12: the header row with the bell)*. The bell lives in
  the board's chat panel header, and `folio comment follow` works as before.
- **Each issue is a card** with a hairline border (`--color-line`) and the
  card radius (`--radius-card`), no fill at rest, 10 px padding, and the
  standard 8 px gap between cards. Hover darkens the border to
  `--color-line-strong`; the selected card keeps that stronger border and
  adds the faint `--color-whisper` fill. The region screenshot keeps its own
  hairline and shrinks to stay inside the card's padding, never touching its
  edge. *(user, 2026-10-12)*
- **The whole card toggles the issue's selection**, not just the bubble:
  clicking the bubble, the region screenshot, or any empty space on the card
  selects an unselected card and deselects a selected one, the same toggle
  `model.setFocus` already did for the bubble. The card (and the bubble) stays
  keyboard-focusable; Enter or Space toggles it the same way. Two things on
  the card do their own job instead of toggling: the reply input bar (its
  text field, its buttons, its attachment chips) and the hover Resolve icon,
  both of which stop the click from reaching the card. *(user, 2026-10-12)*
- **Image thumbnails in a Comments tab card never open.** The region
  screenshot and any image attachment inside an issue card only toggle the
  card, like any other click on it; they do not open in a new tab. A
  non-image attachment (a PDF, a CSV, ...) keeps its normal open/download
  link. The board's chat panel (`ChatPanel.tsx`), which shares the same
  `Chat`/`MessageItem`/`AttachmentList` components, keeps opening images on
  click: the shared `AttachmentList` takes an `openOnClick` prop, default
  `true`, and only the Comments tab passes `false`. *(user, 2026-10-12)*
- **Resolve is an icon** (the Check icon, aria-label and tooltip "Resolve")
  at the card's top-left corner, shown only while the pointer is over that
  card or the card holds keyboard focus, on every card, selected or not. The
  first bubble's row keeps a 32 px left inset so the icon never covers it. In
  View mode there is no Resolve. *(user, 2026-10-12)*
- **A new-comment input bar sits at the top of the Comments tab**, above the
  issue list, the same width as the issue cards (same left and right edges).
  Its placeholder is "New comment on this slide" *(user, 2026-10-12)*. Sending creates a comment on
  the current slide with no region: the server already falls back to the
  whole slide's box `[0, 0, canvas.w, canvas.h]` when a comment is created
  with `region: null` and no marks (`CommentService.create` in
  `packages/server/src/comments/service.ts`), so no server or core change was
  needed — the bar only sends `region: null, marks: []`. It goes through the
  same create path as the bubble composer (`POST /:deck/comments`, via
  `CommentsModel.sendSlide`, which mirrors `send`), so drafts, uploads and
  screenshots behave the same; the new comment appears in the list at once,
  in execution order. With no comments the tab shows just the input bar: the
  "No comments on this slide." line is gone. In View mode the bar is not
  shown, same as the rest of the tab's write affordances. A comment just sent
  this way, or from the on-slide bubble, opens closed like every other card
  (see `region-comments.md`'s "Leaving the bar"); the user opens it by
  clicking it, as today.
- **A closed card with an unread reply shows a bell** (lucide `Bell`, filled,
  in `--color-ink` like the inbox badge's fill) at the card's top-left corner
  — the same corner Resolve uses, so hovering the card swaps the bell for
  Resolve — with the tooltip "New reply" *(user, 2026-10-13)*. It reads the
  same unread count the inbox uses (`api/inbox?scope=<token>`, built on
  `inboxIndex`'s `ReadState`), so it is never shown when the newest message is
  the user's own: `unread` counts only messages from someone else. Selecting
  the card clears it at once (`CommentsModel.setFocus` zeroes it locally) and
  the real read mark is written the moment the opened card's `Chat` mounts, as
  it already was. This bell is a notification, not the thread's follow
  toggle; the Comments tab still carries no follow bell (see **Never** below).

- Clicking a card on the board opens the comment as a chat panel beside the
  board (over it on a phone): bubbles in order, the user's on the right in ink,
  agents' on the left in white with a hairline, each with author and time;
  files and screenshots inline; a composer at the foot with attach, paste and
  drop. New messages appear live and the panel scrolls to them. A modified
  click on a card opens its slide instead. The editor's Comments tab draws a
  thread with the same chat.
- The panel's header names the deck, slide, slots and followers, with the
  follow bell, a link to open the comment on its slide, and Close.
- A comment keeps `followers`. The user follows what they create; a worker
  follows what it claims or replies to. The bell, or `folio comment
  follow|unfollow <cid> --worker W`, changes it.
- Unread counts (the board's header, the editor's inbox button, the landing
  page) and unread dots come only from followed comments. Opening a chat marks
  it read. With the browser's permission, a new message from someone else in
  a followed chat raises a notification while the page is in the background.
- An agent listens with `folio comment watch <cid> --worker W` (or
  `--following` for every comment it follows): one JSON line per new message
  (comment, deck, slide, status, author, time, text, attachment paths).
  `--until-reply` exits after the first message from someone else, so an agent
  can ask the user and wait; `--timeout S` ends the wait (exit 4). It follows
  the server's stream, or polls the files when no server runs.

## Never

- A hint line in the composer ("No region yet: drag on the slide, or click a
  slot"), the word "Attach" beside the paperclip, or "or paste, or drop files".
- A visible author-and-time line over each message; the time is a tooltip.
- A resize grip on the input, or an input taller than its text when it is
  short.
- A second composer: every place a message is typed uses `InputBar`; no
  component keeps its own textarea and send row.
- The slot list ("title, subtitle, note, ...") as a row in a thread card.
- A follow bell, a number or a status text in a Comments tab issue.
  *(user, 2026-10-12)*
- A full-width Resolve button under the thread; a Comments tab card with a
  grey fill and no border at rest. *(user, 2026-10-12)*
- "No comments on this slide." once the tab has a new-comment input bar; a
  copy of `InputBar` for the new-comment bar instead of reusing the shared
  component. *(user, 2026-10-12)*
- A Comments tab card whose only way to deselect is the bubble; a click on
  the region screenshot or an image attachment that opens it instead of
  toggling the card. *(user, 2026-10-12)*
- A sent comment opening selected/expanded instead of closed, on the slide
  side or the slide tab. *(user, 2026-10-13)*
- An unread bell shown when the newest message is the user's own, or one that
  survives the card being opened. *(user, 2026-10-13)*

- An effect whose body returns a value: Chromium's `scrollIntoView` now
  returns a promise, and React called it as a cleanup ("destroy is not a
  function"). Effects that scroll or post have block bodies.

## Where it lives

`packages/web/src/ui/InputBar.tsx`, `packages/web/src/comments/Chat.tsx`,
`Composer.tsx` (the new comment's bar), `CommentsTab.tsx` (the issue list,
the unread bell), `useComments.ts` (`send`, `useUnread`), `packages/web/src/inbox/ChatPanel.tsx`,
`notify.ts`, `packages/server/src/comments/service.ts` (`follow`),
`packages/server/src/comments/routes.ts` (`GET /api/inbox`, `POST
/api/inbox/read`), `packages/cli/src/watchcmd.ts`, `packages/core/src/comments.ts`
(`withFollower`), `inbox.ts` (`following`, `inboxIndex`'s `unread`).

## Checks

`e2e/chat.mjs`: an agent follows; `watch --until-reply` prints the user's
message typed in the board's panel and exits 0; the agent's reply appears live
on the agent's side; after unfollowing, a new message leaves the unread total
and the dot unchanged. The input bar: empty, its field is one line high
(within 2 px); three lines make it about three lines high; cleared, one line
again; it is the thread reply in the Comments tab and the board's chat; Enter
sends and Shift+Enter does not; the bell in the board's chat panel follows
and unfollows. `e2e/comments.mjs`: a Comments tab issue has no bell or status
text; the tab's top input bar sends a whole-slide comment (no region) that
appears in the list at once, lines up with the issue cards' left and right
edges, and is absent in View mode; with no comments the tab shows only the
input bar, no "No comments on this slide." text; clicking empty card space
toggles the issue's region exactly like the bubble does; clicking the region
screenshot opens no popup and only toggles the card; sending a comment from
the top bar leaves it closed (no "Message the agent" bar) rather than
selecting it; a reply posted with `folio comment reply` shows the unread bell
on the closed card, and opening the card removes it.
