# Live: nothing the user does waits for the link

## Demand

- "I dont know if its because of internet lag but I expect all request are optimistic, ie, they will send when there is internet otherwise they store and queue all the request, as my drag and comment thing, the comment box is not showing when I finished drag" *(user, 2026-12-24)*. The box went because a sent or discarded draft was taken away only when the server had answered, whatever draft was open by then.
- "consider queued msg are saved in disk as a file" *(user, 2026-12-24)*.
- "also when there is unsent data and when I tries to close the app there shold be warnings" *(user, 2026-12-24)*.

## Behaviour

- **Comments, replies and resolves** show the moment they are made and go through an outbox (`packages/web/src/comments/outbox.ts`): kept on disk, sent oldest first, again every 2 s and whenever the stream connects. In the desktop app the outbox is a file, `outbox.json`, in the folder of the device's saved copies, written through the front (`PUT /_front/outbox`) and read with every page; elsewhere it is the browser's storage. It is one per device: what is said while working on a saved copy waits for the device itself.
- **Nothing is said twice.** A send that got no answer may have arrived, so before it is sent again the server is asked whether it has it.
- **A refusal** (not a missing link) stays with its reason, Try again and Discard; the rest go on.
- **A draft belongs to its slide.** Beginning one on another slide sends the one left behind when it says something, as any press elsewhere does. Sending or discarding takes the draft away at once.
- **Slide edits** show at once and give way to the server's answer. When there is none, the front saves them in the deck's saved copy (`offline.md`), or, for a deck without one yet, in its light copy: the slides alone, made about two seconds after the deck opens, which cannot be opened but is sent back the same way.
- **Closing the desktop app** with something not sent asks first (folio-desktop, `inject/closing.js`, `src-tauri/src/closing.rs`): how many changes wait, that they are kept on this PC and sent next time, and whether a comment is still being written. A page that does not answer within 1.5 s never keeps the window open.
- **Not queued**, and refused without the device: attaching a file, adding, duplicating, moving or archiving slides in the deck itself (a saved copy takes the slide ones), deck settings, and new decks and folders.

The pattern is an ordinary outbox with optimistic updates; the arrival check in place of request ids, which older servers do not know, is this project's own construction.

## Checks

`packages/web/test/outbox.test.ts`; `packages/server/test/offline.test.ts` for the slides' part.
