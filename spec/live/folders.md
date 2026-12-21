# Live: folders — folders that hold decks

## Demand

- "add a project feature which serves as things like a folder to store the
  deck" *(user, 2026-10-28)*.
- "change the concept of project to folder" *(user, 2026-10-28)*: the
  feature, its commands, API, tools and labels all say folder.
- "I dont like the collaspable bug, I want windows system folder design.
  redesign it"; "I mean I dont like the collasbable thing desig. I want fodler
  thing" *(user, 2026-10-29)*: the home list browses folders like Windows
  File Explorer instead of collapsible sections.
- "the path row should not have border. ... the search bar should not have
  border. all icon and their text title should aligned vertically"; "remove
  type column as well"; "since we have folder icon, well yes it makes sense to
  have deck icon. add pls" *(user, 2026-10-29)*.

## Behaviour

A **folder** groups decks. The user can make a folder,
move decks into it and out of it, open it, and see its decks; the deck list
(home page, `folio` alone, `GET /api/decks`, the CLI deck listing) shows decks
by folder.

### What a folder is on disk

- A folder is a real folder under the workspace's decks dir, e.g.
  `decks/<folder>/<deck>/deck.json`. A deck not in any folder stays where it
  is: `decks/<deck>/deck.json`. A directory under `decks/` is a deck when it
  holds a `deck.json`; it is a folder when it does not hold a
  `deck.json` and it holds a `folder.json` marker **or** at least one deck
  subfolder (a hand-made nested deck is discovered as a folder too).
- A folder's marker is `folder.json` holding `{ "name": "<name>" }`,
  written when the folder is created, so an empty folder keeps existing
  across restarts and in git. The folder's name is kept **as typed** (case
  and spacing) in `folder.json` and shown everywhere; only the **folder** is
  the slug — the name the user gave, slugged the same way a deck title is
  (`deckSlug`'s rule: lower case, runs of anything but letters and digits made
  one hyphen, trimmed, first 60 chars). `folder.json` is a visible file, so
  the user sees the folder in a file manager and in git.
- A deck's folder is **structural, not a field in `deck.json`**: it is the
  name of the deck folder's parent under `decks/`, or none when the deck sits
  directly under `decks/`. Moving a deck into or out of a folder renames its
  folder and changes nothing else: `deck.json` is untouched, so the 8-hex
  token, the `/<deck8>/` address, comments (`decks/<deck>/comments/`), undo
  history and the write log (`decks/<deck>/.folio/`) all move with the folder
  and keep working. Nothing is deleted.

### The deck row gains a folder

- `deckRow` (the light row of `GET /api/decks` and the workspace events) gains
  `folder: string | null`, the deck's folder name or null. The row's
  `dir` stays the absolute deck folder. The server computes `folder` from
  `store.dir` relative to the workspace's `decksDir`.
- `GET /api/decks` (with and without `?archived=1`) carries `folder` on every
  row; everything else about it is unchanged.
- `GET /api/folders` returns `{ folders: [{ name, decks: [deckRow] }] }`, one
  entry per folder sorted by name, each with its deck rows (an empty
  folder has `decks: []`). Decks not in a folder are not in it; they come
  from `/api/decks` with `folder: null`.

### Workspace scanning and the watcher

- `Workspace` mounts decks one level deep (direct) and one folder level deep
  (`decks/<folder>/<deck>/`); empty folders mount nothing.
- The `decks/` watcher follows three levels now (`decks/<folder>/<deck>/deck.json`),
  and maps a changed path to its deck folder whether it is `decks/<deck>/...`
  or `decks/<folder>/<deck>/...`, then reconciles that one folder as today.
- A deck folder that is **renamed** (moved into or out of a folder, by the
  CLI, by the user or by an agent) keeps its token: when the watcher sees the
  new folder while the old folder's `deck.json` is already gone, it unmounts
  the old path and mounts the new one instead of reporting a token collision.
  The workspace events (`deck.added`/`deck.changed`/`deck.removed`) then carry
  the new `folder` and the page's list updates in place, no reload, no
  polling.

### CLI

One new verb group, `folio folder`:

- `folio folder create <name>` — makes `decks/<slug>/folder.json`. Refused
  (writing nothing) with 2 when the name has no letter or digit, when a folder
  of that name already exists (a deck or a folder, named), and 409 wording
  when it is a deck folder. It prints `created decks/<slug>` and the folder
  name.
- `folio folder list [--json]` — every folder with its decks: each folder
  name, then its decks as `token title` (and `dir`), or `(empty)`. `--json`
  prints `{ folders: [{ name, decks: [deckRow] }] }`.
- `folio folder move <deck> --into <name>` / `folio folder move <deck> --out`
  — rename the deck's folder into `decks/<name>/<folder>` or back to
  `decks/<folder>`, keeping the deck's folder name and token. Refused (writing
  nothing) with 2 naming what was wrong: `--into` names a folder that does not
  exist (run `folio folder create <name>` first), the deck is already there,
  or a deck folder of that name already exists at the destination; `--out`
  refuses when the deck has no folder. Prints the deck's folder before and
  after. Works with or without a server; a running server's watcher sees the
  rename and republishes the deck with its new folder.

`folio folder` is added to the usage text; `folio folder --help` prints its
usage.

### MCP

The MCP server mirrors the same verbs as tools, calling the same server
functions (no second implementation):

- `create_folder` → `{ name }` — `folderCreate` (the same function the CLI
  and the route call). Refusals name the fix.
- `list_folders` → `{ workspace? }` — `listFolders` + `deckRow`, the same
  shape `GET /api/folders` returns.
- `move_deck` → `{ deck, folder }` — `moveDeckIntoFolder`; `folder` null or
  omitted moves the deck out. Returns the deck's new `{ token, folder, dir }`.

Each tool's description names the CLI verb it mirrors.

### Web: the home deck list

- The home deck list browses like Windows File Explorer, in its Details
  view, matching the landing page style (cavitas tokens, the existing
  components). *(Supersedes the collapsible folder sections of 2026-10-28.)*
  - An **address bar** above the search, with no border: an **Up** button
    (lucide `ArrowUp`, muted ink, ink on hover, disabled at the top level) and
    a breadcrumb, `All decks`, then `›` and the open folder's name.
  - The search field has no border; it sits on the `whisper` fill. Clicking `All decks` or Up goes to the top.
  - One list with **column headings**: Name, Date modified, Address. Every
    cell has one 16 px line height, so icons and text centre on one line.
  - At the top level the list holds every folder first (a filled yellow
    lucide `Folder` icon in `--color-folder`, the name, how many decks it
    holds, the newest edit of its decks), then the decks in no folder (a muted
    lucide `Presentation` icon, the title, the edit time, the `/<deck8>/`
    address). Folder names and deck titles start in one column. Clicking a folder opens it: the list then
    holds only that folder's decks.
  - The open folder is the page address's `?folder=<name>`, pushed to the
    history, so the browser's Back, a reload and a deck's way back keep it.
  - An empty folder opens to "This folder is empty."
- The header gains a **New folder** button (outline, small, lucide
  `FolderPlus`) next to New deck. It opens the same kind of popover New deck
  uses: a one-line **Name** field (focused on open) and Cancel/Create. Create
  posts `POST /api/folders` with `{ name }`, shows a refusal (danger colour)
  in the popover and writes nothing when the server refuses, and otherwise the
  new folder appears in the list at once. Empty folders render their header
  with no decks.
- Each deck row gains a **Move** control: on hover (or keyboard focus), a
  small ghost icon button (lucide `FolderInput`, same 28 px target and tooltip
  style as Archive, accessible name "Move <title> to a folder") just left of
  the token, beside Archive. Clicking it opens a small popover listing every
  folder plus **No folder** (the deck's current place marked), one
  `RadioItem` each; choosing one posts `POST /api/decks/<deck8>/move` with
  `{ folder: name | null }` and the list updates in place (the row moves to
  the chosen folder). The click never follows the row's link.
- Search at the top level lists every matching deck, in any folder, and the
  folders whose name matches; inside a folder it narrows that folder's decks.
  Opening a folder clears the search. Sort orders the decks; folders stay
  first, by name. The Archived toggle lists archived decks the same way. The
  search text, the sort, the Archived toggle, the scroll and the open folder
  stay when rows change in place.
- Live updates: the deck list follows the workspace channel exactly as today
  (`deck.added`/`deck.changed`/`deck.removed`), and the rows' new `folder`
  field is applied, so a deck moved or created by the CLI, another tab or an
  agent regroups in place. The set of folders is read from
  `/api/folders` on load and on every stream (re)connection/resync, and
  re-read after the page's own create-folder and move actions; a folder a
  deck moves into is also derived from the deck's own `folder`, so it appears
  even before the next read. The folder names are read with the deck list,
  so the 30 s background read, the read on coming back to the window and
  the per-server cache of `spec/chrome/landing.md` cover them too
  *(2026-12-21)*. Nothing else about the editor changes; the editor's Slide
  tab is untouched.
- The address bar ends with **Refresh** (lucide `RefreshCw`), so every
  folder view, the top level included, has one in its header: one click
  reads the whole list once and the icon turns while it runs
  (`spec/chrome/landing.md`, "Refresh") *(user, 2026-12-21: "we need a
  refresh button in the folders")*.

## Never

- Collapsible folder sections with chevrons on the home list (replaced
  2026-10-29: "I dont like the collasbable thing desig").

- Storing the folder in `deck.json`: it would mean rewriting the deck file on
  a move, and a move must not change the token or the undo history.
- Changing a deck's token or address when it moves.
- Deleting a folder or a deck; the only way out of a list is archive, as
  before. Moving the last deck out of a folder leaves the (empty) folder
  folder in place, since `folder.json` keeps it.
- A second copy of deck-listing or move logic in the CLI, the MCP server or
  the route: they share the server functions.
- A second event channel for folder changes. (Background reads of
  `/api/decks` and `/api/folders` were asked for on 2026-12-21; see
  `spec/chrome/landing.md`.)
- Adding anything to the editor's Slide tab.

## Where it lives

`packages/server/src/folders.ts` (`folderName`, `folderSlugOf`,
`folderDisplayName`, `folderDirs`, `listFolders`, `folderSlug`,
`createFolder`, `moveDeckIntoFolder`), `packages/server/src/workspace.ts`
(two-level mount), `packages/server/src/deckwatch.ts` (`deckRow` gains
`folder`; the rename-tolerant rescan that tells the app to re-point the
deck's watcher and rebuild its manifest), `packages/server/src/server.ts`
(`/api/decks` folder field, `/api/folders`, the move route), `packages/cli/src/foldercmds.ts`, `packages/cli/src/
commands.ts`, `packages/mcp/src/tools.ts` and `handlers.ts`,
`packages/web/src/landing/` (`Landing.tsx`, `DeckRows.tsx`, `NewFolder.tsx`,
`MoveDeck.tsx`, `liveDecks.ts`, `deckEvents.ts`).

## Checks

- `packages/server/test/folders.test.ts`: `folderName` for a direct and a
  nested deck, and the display name (case kept) from `folder.json`;
  `folderDirs` lists a marker folder, a folder holding a deck, and skips
  deck folders and hidden folders; `listFolders` groups mounted decks and
  includes empty folders, by display name; `createFolder` writes
  `folder.json` with the name as typed and the folder slug, and refuses a
  duplicate, a deck-folder name and an empty name; `moveDeckIntoFolder`
  renames the folder, keeps the token, moves out, and refuses an unknown
  folder, an already-there deck and a destination name collision; the
  workspace mounts a deck one level deep and one folder level deep; the
  `/api/folders` route, `/api/decks` carrying `folder`, the move route
  (including the rename race), and that a deck moved while the server runs
  keeps the same manifest (its slide list is rebuilt from the new folder).
- `packages/cli/test/foldercmds.test.ts`: `folio folder create | list | move
  --into | move --out` against a temporary workspace, including each refusal
  and `--json`.
- `packages/mcp/test/tools.test.ts` and `handlers.test.ts` gain the three tools
  (names, schemas, the CLI-verb map) and their handlers against a temporary
  workspace.
- `e2e/folders.mjs` (written, not run on this machine — no Chromium): the
  home page lists folders like File Explorer and opens one by click and
  `?folder=`, Up returns to the top, New folder makes an empty folder, Move puts a deck into a folder and out again with the
  token unchanged, search and sort apply across groups, and a deck moved by the
  CLI regroups live.
