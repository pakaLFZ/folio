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

## Behaviour

- **Comment mode** (top row). A drag on the slide sets the region; a click
  takes the box of the slot under the pointer. The floating toolbar at the foot
  of the scene offers Region, Pen, Rectangle and Arrow, Undo and Clear. Marks
  are vectors in pt on the pack canvas, drawn in ink over the slide; they never
  change the slide. Without a region, the region is the sketch's bounding box.
- Entering comment mode opens the Comments tab with the composer; once a region
  or a sketch exists it names the slots the region covers. Before that it says
  nothing: no hint line. The composer is the shared input bar (one line, the
  paperclip, Send; see `chat-and-following.md`). *(user, 2026-10-12: "red
  means remove (for simplicity)")*
- **The record** is one file, `comments/<cid>.json`: slide, the slide's
  revision, region, marks, the covered slots as they were (text, figure path, or
  hook with its inputs and last run, and overflow), the thread, status,
  assignee, followers and queue rank.
- **Screenshots** are rendered on the server through the print page with the
  region and the sketch drawn on it: `shot-slide.png` and `shot-region.png` (at
  2x), in `comments/<cid>/`. A reply on a slide that changed since adds a new
  pair.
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

## Where it lives

`packages/core/src/comments.ts`, `packages/server/src/comments/`
(`service.ts`, `store.ts`, `shots.ts`, `routes.ts`),
`packages/web/src/comments/` (`Sketch.tsx`, `marks.tsx`, `CommentToolbar.tsx`,
`CommentsTab.tsx`, `useComments.ts`), `packages/cli/src/commentcmds.ts`,
`services.ts` (the table).

## Checks

`e2e/comments.mjs`: a region over the note and the figure lists both slots;
both screenshots exist; the arrow and the attachment are kept; `folio status`
prints the comment first; a worker's reply appears live; its pin shows in
Comment mode and no pin shows in Edit mode; Resolve archives it.
