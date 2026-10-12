# Comments: a region, a sketch and a message

## Demand

- "select regions in the ppt, and leave comments, and agent will have access to
  a list of the comment that gave, which include screenshot, involved
  component, and my message. and it can leave comments to my comments as well,
  until its resolved and the comment is archived. the comment list for agent,
  e.g. show during compile or status check." *(user, 2026-10-12)*
- "add a quick canvas when user are in comment mode so that they can draw, put
  rectangles, draw arrows to help commentin" *(user, 2026-10-12)*
- Only the user resolves; a worker may mark a comment answered.
  *(user, 2026-10-12)*
- "remove red bit": the user struck through the numbered pins drawn on the
  slide in Edit mode. *(user, 2026-10-12)*
- "when I select, automatically insert a msg bubble next to it"
  *(user, 2026-10-12)*
- "for the selected region screenshot, auto hide the selection border in the
  selection screenshot" *(user, 2026-10-12)*: the user circled two inbox cards
  whose previews were all dashed border.

## Behaviour

- **Comment mode** (top row). A drag on the slide sets the region; a click
  takes the box of the slot under the pointer. The floating toolbar at the foot
  of the scene offers Region, Pen, Rectangle and Arrow, Undo and Clear. Marks
  are vectors in pt on the pack canvas, drawn in ink over the slide; they never
  change the slide. Without a region, the region is the sketch's bounding box.
- **The bubble.** Releasing a region (or finishing a mark) in comment mode
  opens the new-comment composer in a small glass card on the canvas, next to
  the selection, with a pointer toward it; its text field takes focus at once.
  Its head names the slots the region covers. It sits to the right of the
  selection's top-right corner; if that runs off the scene or under the panel
  it flips to the left, then below, then above. It never covers the selection.
  A redrawn region moves it and keeps the typed text; it follows the slide's
  zoom and the window's size. The pen, rectangle and arrow keep drawing while
  it is open, and their marks join this comment. Send closes it and the pin
  appears; Esc or its close button discards the draft. Below 900 px it docks
  to the foot of the window as a sheet.
- The bubble's composer is the shared input bar (one line, the paperclip,
  Send; see `chat-and-following.md`), with no hint line. *(user, 2026-10-12:
  "red means remove (for simplicity)")*
- Entering comment mode opens the Comments tab: this slide's threads, with the
  hint "Draw a region on the slide to comment" while nothing is selected.
- **The record** is one file, `comments/<cid>.json`: slide, the slide's
  revision, region, marks, the covered slots as they were (text, figure path, or
  hook with its inputs and last run, and overflow), the thread, status,
  assignee, followers and queue rank.
- **Screenshots** are rendered on the server through the print page:
  `shot-slide.png` and `shot-region.png` (at 2x), in `comments/<cid>/`. A reply
  on a slide that changed since adds a new pair. Both carry the user's sketch
  (pen, rectangle, arrow) and never the selection border: no dashed rectangle,
  outline or tint. `shot-region.png` is the slide content inside the region
  plus the sketch. `shot-slide.png` locates the region with four faint ink
  corner ticks just outside it, hidden before the region shot is taken. The
  editor's Comment mode still draws the selection as before.
- **Re-taking screenshots**: `folio comment reshoot <cid> | --all [path]
  [--force]` re-renders the pairs in the current style, through the running
  server or headless. A pair whose slide has changed since it was taken is
  kept and named, so an old pair never silently shows today's slide; `--force`
  re-takes it from today's slide.
- Open comments show as numbered ink pins at their region's corner, **only in
  Comment mode**; Edit and View draw no pins. Opening a comment from the inbox
  or the Comments tab switches to Comment mode, so its pin, region and sketch
  show.
- **Agents** see comments every time they compile: `folio status`, `check` and
  `pdf` print the open-comment table first (id, slide, slots, whose turn, the
  last message, screenshot path, link). `folio comments <deck> [--json]` lists
  them with every message and file path. Open comments are a note
  (`FOLIO-CMT-001`, "awaits a reply"), never a failure; a comment whose slot or
  slide is gone is `FOLIO-CMT-002`, orphaned, not lost.
- **Replies**: `folio comment reply <cid> "text" [--attach F] [--answered]`.
  `--answered` (or `folio comment answered`) moves it to Review.
- **Resolve** (the user only) moves the comment and its folder to
  `comments/.archive/YYYY-MM-DD/`; Reopen brings it back. Nothing is deleted.
- Every browser sees new comments and replies live, from any writer, a CLI
  without a server included.

## Never

- Comments inside the slide source (open-slide stores base64 markers in JSX).
- A worker resolving a comment.
- Red pins: danger red is for warnings only; pins are ink.
- The hint "No region yet: drag on the slide, or click a slot." in the
  composer; a resize grip, the word "Attach" or "or paste, or drop files"
  there; a composer with its own textarea instead of the shared input bar.
- Comment pins drawn on the slide in Edit or View mode. *(user, 2026-10-12)*
- The new-comment composer only in the side panel, far from the region it is
  about; and two composers for one draft.
- The selection border in a screenshot: the dashed region rectangle, its
  outline or its tint in `shot-region.png` or `shot-slide.png`.
  *(user, 2026-10-12)*

## Where it lives

`packages/core/src/comments.ts`, `packages/server/src/comments/`
(`service.ts`, `store.ts`, `shots.ts`, `routes.ts`),
`packages/web/src/comments/` (`Sketch.tsx`, `marks.tsx`, `CommentToolbar.tsx`,
`CommentBubble.tsx`, `bubblePlace.ts`, `CommentsTab.tsx`, `useComments.ts`),
`packages/web/src/print/PrintView.tsx` (the screenshot overlay),
`packages/cli/src/commentcmds.ts`, `reshootcmd.ts`,
`services.ts` (the table).

## Checks

`e2e/comments.mjs`: the bubble opens within 200 ms of the mouseup, beside the
region and not over it, on screen at 1440x900 and 390x844, with its text field
focused; Esc discards it; Send closes it; a region over the note and the figure
lists both slots;
both screenshots exist; the arrow and the attachment are kept; `folio status`
prints the comment first; a worker's reply appears live; its pin shows in
Comment mode and no pin shows in Edit mode; Resolve archives it.
