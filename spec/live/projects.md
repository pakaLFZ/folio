# Live: projects — folders that hold decks

## Demand

- "add a project feature which serves as things like a folder to store the
  deck" *(user, 2026-10-28)*.

## Behaviour

A **project** groups decks the way a folder does. The user can make a project,
move decks into it and out of it, open it, and see its decks; the deck list
(home page, `folio` alone, `GET /api/decks`, the CLI deck listing) shows decks
by project.

### What a project is on disk

- A project is a real folder under the workspace's decks dir, e.g.
  `decks/<project>/<deck>/deck.json`. A deck not in any project stays where it
  is: `decks/<deck>/deck.json`. A folder is a deck folder when it holds a
  `deck.json`; a folder is a project folder when it does not hold a
  `deck.json` and it holds a `project.json` marker **or** at least one deck
  subfolder (a hand-made nested deck is discovered as a project too).
- A project folder's marker is `project.json` holding `{ "name": "<name>" }`,
  written when the project is created, so an empty project keeps existing
  across restarts and in git. The project's name is kept **as typed** (case
  and spacing) in `project.json` and shown everywhere; only the **folder** is
  the slug — the name the user gave, slugged the same way a deck title is
  (`deckSlug`'s rule: lower case, runs of anything but letters and digits made
  one hyphen, trimmed, first 60 chars). `project.json` is a visible file, so
  the user sees the project in a file manager and in git.
- A deck's project is **structural, not a field in `deck.json`**: it is the
  name of the deck folder's parent under `decks/`, or none when the deck sits
  directly under `decks/`. Moving a deck into or out of a project renames its
  folder and changes nothing else: `deck.json` is untouched, so the 8-hex
  token, the `/<deck8>/` address, comments (`decks/<deck>/comments/`), undo
  history and the write log (`decks/<deck>/.folio/`) all move with the folder
  and keep working. Nothing is deleted.

### The deck row gains a project

- `deckRow` (the light row of `GET /api/decks` and the workspace events) gains
  `project: string | null`, the deck's project folder name or null. The row's
  `dir` stays the absolute deck folder. The server computes `project` from
  `store.dir` relative to the workspace's `decksDir`.
- `GET /api/decks` (with and without `?archived=1`) carries `project` on every
  row; everything else about it is unchanged.
- `GET /api/projects` returns `{ projects: [{ name, decks: [deckRow] }] }`, one
  entry per project folder sorted by name, each with its deck rows (an empty
  project has `decks: []`). Decks not in a project are not in it; they come
  from `/api/decks` with `project: null`.

### Workspace scanning and the watcher

- `Workspace` mounts decks one level deep (direct) and one project level deep
  (`decks/<project>/<deck>/`); empty project folders mount nothing.
- The `decks/` watcher follows three levels now (`decks/<project>/<deck>/deck.json`),
  and maps a changed path to its deck folder whether it is `decks/<deck>/...`
  or `decks/<project>/<deck>/...`, then reconciles that one folder as today.
- A deck folder that is **renamed** (moved into or out of a project, by the
  CLI, by the user or by an agent) keeps its token: when the watcher sees the
  new folder while the old folder's `deck.json` is already gone, it unmounts
  the old path and mounts the new one instead of reporting a token collision.
  The workspace events (`deck.added`/`deck.changed`/`deck.removed`) then carry
  the new `project` and the page's list updates in place, no reload, no
  polling.

### CLI

One new verb group, `folio project`:

- `folio project create <name>` — makes `decks/<slug>/project.json`. Refused
  (writing nothing) with 2 when the name has no letter or digit, when a folder
  of that name already exists (a deck or a project, named), and 409 wording
  when it is a deck folder. It prints `created decks/<slug>` and the project
  name.
- `folio project list [--json]` — every project with its decks: each project
  name, then its decks as `token title` (and `dir`), or `(empty)`. `--json`
  prints `{ projects: [{ name, decks: [deckRow] }] }`.
- `folio project move <deck> --into <name>` / `folio project move <deck> --out`
  — rename the deck's folder into `decks/<name>/<folder>` or back to
  `decks/<folder>`, keeping the deck's folder name and token. Refused (writing
  nothing) with 2 naming what was wrong: `--into` names a project that does not
  exist (run `folio project create <name>` first), the deck is already there,
  or a deck folder of that name already exists at the destination; `--out`
  refuses when the deck has no project. Prints the deck's folder before and
  after. Works with or without a server; a running server's watcher sees the
  rename and republishes the deck with its new project.

`folio project` is added to the usage text; `folio project --help` prints its
usage.

### MCP

The MCP server mirrors the same verbs as tools, calling the same server
functions (no second implementation):

- `create_project` → `{ name }` — `projectCreate` (the same function the CLI
  and the route call). Refusals name the fix.
- `list_projects` → `{ workspace? }` — `listProjects` + `deckRow`, the same
  shape `GET /api/projects` returns.
- `move_deck` → `{ deck, project }` — `moveDeckIntoProject`; `project` null or
  omitted moves the deck out. Returns the deck's new `{ token, project, dir }`.

Each tool's description names the CLI verb it mirrors.

### Web: the home deck list

- The home deck list groups decks under their project, matching the existing
  landing page style exactly (cavitas tokens, the existing components). Decks
  not in a project stay ungrouped at the top, as the rows are today. Then each
  project is a **collapsible** section: a header row with the project name and
  a chevron (lucide `ChevronRight`/`ChevronDown`), and its deck rows beneath.
  Clicking the header toggles it; the open/closed state lives in component
  state, all sections open by default.
- The header gains a **New project** button (outline, small, lucide
  `FolderPlus`) next to New deck. It opens the same kind of popover New deck
  uses: a one-line **Name** field (focused on open) and Cancel/Create. Create
  posts `POST /api/projects` with `{ name }`, shows a refusal (danger colour)
  in the popover and writes nothing when the server refuses, and otherwise the
  new project appears in the list at once. Empty projects render their header
  with no decks.
- Each deck row gains a **Move** control: on hover (or keyboard focus), a
  small ghost icon button (lucide `FolderInput`, same 28 px target and tooltip
  style as Archive, accessible name "Move <title> to a project") just left of
  the token, beside Archive. Clicking it opens a small popover listing every
  project plus **No project** (the deck's current place marked), one
  `RadioItem` each; choosing one posts `POST /api/decks/<deck8>/move` with
  `{ project: name | null }` and the list updates in place (the row moves to
  the chosen group). The click never follows the row's link.
- Search and sort keep working across the whole list: search narrows decks in
  every group (empty projects hide while searching), sort orders the decks
  within each group, and the Archived toggle still lists archived decks,
  grouped the same way. The search text, the sort, the Archived toggle, the
  scroll and each section's open/closed state stay when rows change in place.
- Live updates: the deck list follows the workspace channel exactly as today
  (`deck.added`/`deck.changed`/`deck.removed`), and the rows' new `project`
  field is applied, so a deck moved or created by the CLI, another tab or an
  agent regroups in place. The set of project folders is read from
  `/api/projects` on load and on every stream (re)connection/resync, and
  re-read after the page's own create-project and move actions; a project a
  deck moves into is also derived from the deck's own `project`, so it appears
  even before the next read. Nothing else about the editor changes; the
  editor's Slide tab is untouched.

## Never

- Storing the project in `deck.json`: it would mean rewriting the deck file on
  a move, and a move must not change the token or the undo history.
- Changing a deck's token or address when it moves.
- Deleting a project or a deck; the only way out of a list is archive, as
  before. Moving the last deck out of a project leaves the (empty) project
  folder in place, since `project.json` keeps it.
- A second copy of deck-listing or move logic in the CLI, the MCP server or
  the route: they share the server functions.
- A second event channel or polling `/api/decks` for project changes.
- Adding anything to the editor's Slide tab.

## Where it lives

`packages/server/src/projects.ts` (`projectName`, `projectSlugOf`,
`projectDisplayName`, `projectFolders`, `listProjects`, `projectSlug`,
`createProject`, `moveDeckIntoProject`), `packages/server/src/workspace.ts`
(two-level mount), `packages/server/src/deckwatch.ts` (`deckRow` gains
`project`; the rename-tolerant rescan that tells the app to re-point the
deck's watcher and rebuild its manifest), `packages/server/src/server.ts`
(`/api/decks` project field, `/api/projects`, the move route), `packages/cli/src/projectcmds.ts`, `packages/cli/src/
commands.ts`, `packages/mcp/src/tools.ts` and `handlers.ts`,
`packages/web/src/landing/` (`Landing.tsx`, `DeckRows.tsx`, `NewProject.tsx`,
`MoveDeck.tsx`, `liveDecks.ts`, `deckEvents.ts`).

## Checks

- `packages/server/test/projects.test.ts`: `projectName` for a direct and a
  nested deck, and the display name (case kept) from `project.json`;
  `projectFolders` lists a marker folder, a folder holding a deck, and skips
  deck folders and hidden folders; `listProjects` groups mounted decks and
  includes empty projects, by display name; `createProject` writes
  `project.json` with the name as typed and the folder slug, and refuses a
  duplicate, a deck-folder name and an empty name; `moveDeckIntoProject`
  renames the folder, keeps the token, moves out, and refuses an unknown
  project, an already-there deck and a destination name collision; the
  workspace mounts a deck one level deep and one project level deep; the
  `/api/projects` route, `/api/decks` carrying `project`, the move route
  (including the rename race), and that a deck moved while the server runs
  keeps the same manifest (its slide list is rebuilt from the new folder).
- `packages/cli/test/projectcmds.test.ts`: `folio project create | list | move
  --into | move --out` against a temporary workspace, including each refusal
  and `--json`.
- `packages/mcp/test/tools.test.ts` and `handlers.test.ts` gain the three tools
  (names, schemas, the CLI-verb map) and their handlers against a temporary
  workspace.
- `e2e/projects.mjs` (written, not run on this machine — no Chromium): the
  home page groups decks under collapsible project sections, New project makes
  an empty section, Move puts a deck into a project and out again with the
  token unchanged, search and sort apply across groups, and a deck moved by the
  CLI regroups live.
