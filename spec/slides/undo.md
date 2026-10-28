# Undo and redo of every editor operation

## Demand

- In decks/formate-rotation the user archived s001 and s008 by accident from
  the editor (2026-10-13 18:15Z) and nothing could bring them back; another
  session restored them by hand from `slides/.archive/`. The user: "ask claude-1
  to ask codex to add ctrl z to all operation" *(user, 2026-10-14)*. Every
  operation means archive and delete, reorder, text and content edits, box
  moves, override changes and comment actions; Ctrl+Shift+Z or Ctrl+Y redoes.
- Whose operations: "Mine, across tabs and reloads" *(user, 2026-10-14)*. The
  history is the user's own operations on a deck, kept on the server, so it
  survives a reload and is shared by every tab open on that deck. An agent's
  or the CLI's writes are never undone by Ctrl+Z; the CLI's own writes are
  recorded too and are undone with `folio undo` / `folio redo`, never with
  the keys.
- On screen: "Keys only" *(user, 2026-10-14)*: no toast, no button, nothing
  added to the editor. Superseded for a refusal *(2026-10-28)*: a refused
  undo or redo shows a one-line status naming why (for example "undo
  refused: the slide changed while you worked"), so the user can tell
  "nothing to undo" from "refused because an agent edited the slide"; no
  button, no modal, nothing in the Slide tab.
- A CLI restore for an archived slide *(fornax-claude-3, relaying the
  incident, 2026-10-14)*.

## Behaviour

- **Keys.** Ctrl+Z (Cmd+Z on macOS) undoes the user's last operation on the
  open deck; Ctrl+Shift+Z or Ctrl+Y (Cmd+Shift+Z) redoes it. They act in Edit
  only. With the caret in a text, a text's own edit history comes first, as
  now (`rich-text.md`); once that text's edits are committed as a write, that
  write is one entry here. In an input bar, a search field or any other input
  the browser's own undo stays.
- **What is one entry.** One user write is one entry: an archive (with the
  order change that comes with it), a delete, a reorder, a new or duplicated
  slide, a paste, a slide patch (a committed text edit, a block or table
  edit, a property change), a box move, resize, nudge or reset, an override
  change, a shape added, changed or removed, and a comment sent, resolved,
  reopened, replied to, re-ranked or deleted. A write that touches several
  files (archive plus order) is one entry and is undone in one step.
- **Where it is kept.** On the server, per deck, in `.folio/undo/`: the undo
  list and the redo list. Each entry records, for every file it changed, the
  bytes before and after (absent when the file did not exist) and the
  revision after, and which worker wrote it. Writes from the browser
  (`worker: "user"`) and the CLI's own writes are recorded; an agent's HTTP
  write is not. The lists keep the last 200 entries; older ones are dropped.
- **Undo.** Undo takes the newest entry and writes every file back to its
  before bytes (an archived slide comes back from `slides/.archive/` to
  `slides/`, and the order is restored), as one revision-checked write, then
  moves the entry onto the redo list. Redo does the reverse. Both are logged
  in `.folio/log/<date>.jsonl` as op `undo` or `redo` with the entry's ops.
  A file created by the user is moved into a dated `.archive/` beside its
  original location on undo; redo writes it back. Live tabs see the change
  through the usual events.
- **Never overwrite someone else's write.** If any file the entry touched no
  longer has the entry's after revision (an agent or the CLI changed it
  since), the undo is refused, nothing is written, the entry is left where it
  is, and the refusal is logged; Ctrl+Z then shows a one-line status naming
  the reason (for example "undo refused: the slide changed while you
  worked"), while "nothing to undo" stays silent. Redo is refused the same
  way against the before revision. Ctrl+Z steps only the newest
  `worker: "user"` entry; `folio undo` steps the newest entry of any worker.
- **A new operation clears redo.** A new user write after an undo empties
  the redo list.
- **The box-move history** of `drawing.md` (`boxHistory.ts`, current slide
  only, per tab) is replaced by this one.
- **CLI.** `folio slide restore <deck> <slide>` moves the newest archived
  copy of that slide back into `slides/` and puts it back in the order at its
  old place (after the slide that preceded it when it was archived, else
  first), and refuses by name if the slide already exists or has no archived
  copy. `folio undo <deck>` and `folio redo <deck>` apply the newest entry of
  the history from the command line — the user's or the CLI's own write,
  whichever came last — with the same refusals, and print what they undid.

## Never

- A toast, a button, a menu item or anything added to the Slide tab for
  undo *(user, 2026-10-14: "Keys only")*. A refusal is the exception: it
  shows the one-line status naming why (not a toast, button, menu or modal),
  and "nothing to undo" stays silent.
- Undoing an agent's write from the user's Ctrl+Z.
- A history kept only in the browser tab.

## Status

- Implemented: server history, revision checked undo and redo, editor keys,
  CLI undo, redo and archived slide restore. History holds the last 200
  writes per deck (the user's and the CLI's own) and survives reloads and
  tabs. A refused undo or redo shows a one-line status naming why.

## Where it lives

`packages/server/src/write-recording.ts` holds the request's AsyncLocalStorage
context. `fsutil.ts` captures before bytes when an atomic write or move first
touches a deck file; `server.ts` captures after bytes for those paths on success.
`undo.ts`'s `recordDeckWrite` wraps a CLI write in the same recording and
records it with the CLI's worker, so `folio undo` can undo it.
No deck is scanned, and writes outside the context are not attributed to the
user. `.folio/` and `.shots/` are excluded. `undo.ts` stores entries and applies
revision checked undo, redo and restore; `deckstore.ts` stores each archived
slide's former predecessor beside its copy. All editor write
routes, including `routes-deck.ts`, `routes-overrides.ts` and
`comments/routes.ts` (including workspace inbox actions), pass through it.
`comments/service.ts` refreshes entries after derived screenshots arrive.
`packages/web/src/editor/ShapeTools.tsx`
handles deck keys, `deckState.ts` and `packages/web/src/api.ts` call the
server; the former `boxHistory.ts` is removed and box writes use `shapeWrites.ts`.
`packages/cli/src/undocmd.ts` implements the commands, dispatched by
`commands.ts` and `overridecmd.ts`.

## Checks

- Unit: an entry with several files undoes and redoes all of them; a created
  file is archived on undo; concurrent writes outside the recording context
  are excluded; unrelated large files are never read; a file changed by
  another worker since makes the undo refuse with nothing written; a new write
  clears redo; the 200-entry cap; `recordDeckWrite` records a CLI write; a
  worker-filtered step skips other workers' entries while the unfiltered CLI
  step undoes any.
- e2e: archive a slide in the editor, Ctrl+Z brings it back in its place,
  Ctrl+Y archives it again; a reorder, a text edit, a box move, an override
  change and a comment resolve each undo and redo; a reload keeps the
  history; a second tab undoes the first tab's write; an agent write in
  between makes the undo refuse and leaves the agent's change.
- CLI: `folio slide restore` puts an archived slide back at its old place and
  refuses an existing slide by name; a CLI write (`new`, `patch`, `override`,
  `shape add`, `text add`, `block add`, `slide rm/move/dup`) is recorded and
  undone by `folio undo` / `redo`.

`packages/server/test/undo.test.ts` covers multi-file entries, stale writes,
redo clearing and the cap. `e2e/undo.mjs` covers browser keys across tabs and
reloads, archive, reorder, text, box and override edits, comment sending,
resolution and inbox moves, agent conflicts and CLI commands; it is in
`e2e/run-all.sh`.
