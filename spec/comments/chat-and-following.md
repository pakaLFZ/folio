# Comments: a tiny chat, followed by the user and by agents

## Demand

- "can u , for each comment, make it like followable so that agent can follow
  it and user can follow it as well, like having a tiny chat inside."
  *(user, 2026-10-12)*

## Behaviour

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

- An effect whose body returns a value: Chromium's `scrollIntoView` now
  returns a promise, and React called it as a cleanup ("destroy is not a
  function"). Effects that scroll or post have block bodies.

## Where it lives

`packages/web/src/comments/Chat.tsx`, `packages/web/src/inbox/ChatPanel.tsx`,
`notify.ts`, `packages/server/src/comments/service.ts` (`follow`),
`packages/cli/src/watchcmd.ts`, `packages/core/src/comments.ts`
(`withFollower`), `inbox.ts` (`following`).

## Checks

`e2e/chat.mjs`: an agent follows; `watch --until-reply` prints the user's
message typed in the board's panel and exits 0; the agent's reply appears live
on the agent's side; after unfollowing, a new message leaves the unread total
and the dot unchanged.
