# Live: the desktop app's own pages

## Demand

- "I expect folio to have its own ui even if its rendering cloud stuff. it should not be hard. this comes with a benefit: when the internet suddently fuck up, the current mode is fucked and the app is dead. I have to force close it. with proper ui, I have the choice of continue working on the cached copy or switch to local device." *(user, 2026-12-23)*
- "current app seems to be slow in terms of responding to a change on cloud. in theory it should be real time" *(user, 2026-12-23)*. Measured the same day: on a working link a slide written on the host is on the page about 30 ms after (plus the network); the delay was a link that had dropped and was not reopened.

## Behaviour

- **`folio front`** is one HTTP address on this computer (port 4319, else a free one) that the desktop app starts and shows for as long as it runs. It serves this folio's own HTML and assets, so the window looks the same whatever version the device runs, and passes everything else (JSON, files, streams, downloads) to the device's server. A page's bootstrap is read from the device's `boot` routes. The pattern is an ordinary reverse proxy; its use here is this project's own construction.
- **The device** comes from the app, one JSON line per change on the front's input: `{id, name, kind, state, error, url, copies}`. The front ends when its input does. Pages carry it as `boot.source`.
- **A dead link is noticed** by asking the device's `api/whoami` every 2.5 s: a refused address at once, a frozen one after three unanswered asks of 4 s. Every request under way is then ended, so nothing in the page hangs, and new ones get 503 "<name> is not connected". While a device is still connecting, a question waits up to 8 s for it, so a start does not read as a lost link. The page's event stream waits for as long as the device is away and opens when it answers, so the page reads again at once.
- **The page stays** as it is when the link drops. A page opened meanwhile is the waiting page (`Waiting.tsx`), which opens the deck by itself when the device answers.
- **A slide save that gets no answer** goes into the deck's saved copy (`offline.md`) and the page goes on from there; it is sent when the link is back.
- `GET /_front/state?deck=<deck8>` tells the app's strip (folio-desktop, `inject/link.js`) the device, the link's phase, whether the deck has a copy, its unsent edits, and the last reports. The strip offers the saved copy, Change device and Reconnect *(user, 2026-12-28: "all app must have a built in ui in itself just in case network went off thus one can either change device or reconnect")*; the app reconnects by itself, with pauses that grow from 5 s to a minute.
- **Settings** is a page of its own at `/settings` *(user, 2026-12-24: "redesign setting page so that its an actual page instead a popover")*: the front serves it empty (`view: "settings"`) and the app fills it (folio-desktop, `inject/desktop.js`): text size, devices, saved copies, in one column of titled groups as paperbank's.
- It answers only requests to this computer's own address, and writes only from its own pages.

## Never

- The window showing a page a device rendered, or navigating to a device's address.
- A request left hanging on a dead link.

## Where it lives

`packages/server/src/front/` (`front.ts`, `link.ts`, `proxy.ts`, `away.ts`, `keeper.ts`), `packages/cli/src/frontcmd.ts`, `packages/web/src/Waiting.tsx`; in folio-desktop `src-tauri/src/front.rs`, `inject/link.js`.

## Checks

`packages/server/test/offline.test.ts`, "the front": its page and streams, a frozen link, a save as the link drops, a saved copy's writes and refusals, foreign origins.
