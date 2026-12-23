# Live: saved copies of a device's decks

## Demand

- "I have the choice of continue working on the cached copy" *(user, 2026-12-23)*.
- Offline edits, when the host is back: "send, if conflict, make copy" *(user, 2026-12-23)*. Read as: the conflicting slide is added as a copy right after the host's own.
- Which decks are kept: those opened *(user, 2026-12-23)*.

## Behaviour

- **A copy** is made when a deck of an ssh device has been on screen for 20 s (the app exports it on the host, raw data left out, and `folio offline install` swaps it in whole). While the deck is on screen, slides changed on the host are brought in every 20 s, and a save the host took is noted at once. Plots drawn since the last whole copy are not brought in.
- **Marks** (`.saved/<deck8>.json` beside the copies) hold each slide's revision here and on the host. A slide whose file has another revision than its mark was edited here. A copy with unsent edits is never replaced or refreshed.
- **Working on a copy** the page takes everything that stays in the slides: text, slots, new, pasted, duplicated, archived and moved slides, pasted pictures, undo, exports. Comments, new decks, deck settings, folders and packs need the host and are refused with a line that says so. The deck list shows the host's other decks greyed, in the folders they have there.
- **Sending back** happens whenever the front reaches the host again, slide by slide:
  - a slide the host has not changed takes the edit (`If-Match` on the marked revision);
  - one changed on both sides keeps the host's version, and the one edited here is added right after it as a new slide; the same change on both sides makes no copy;
  - a new slide goes in at its place, an archived one is archived unless the host changed it since, a new order is applied unless the host's order changed too, and pictures the host lacks are uploaded.
  - A slide the host refuses stays in the copy and is named in the report. Marks are written after each step, so a link that drops half way sends nothing twice.
  The rule is optimistic concurrency with a conflict copy, as file-sync programs do it.

## Never

- Overwriting or archiving a slide the host changed after the copy was taken.
- Replacing a copy that holds unsent edits.

## Where it lives

`packages/server/src/offline/` (`copies.ts`, `host.ts`, `push.ts`, `pull.ts`), `packages/server/src/front/keeper.ts` and `away.ts`, `packages/cli/src/frontcmd.ts`; in folio-desktop `src-tauri/src/offline.rs`.

## Checks

`packages/server/test/offline.test.ts`, `packages/cli/test/frontcmd.test.ts`.
