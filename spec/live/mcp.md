# Live: MCP server for coding agents

## Demand

- A **thin MCP stdio server** in a new package that lets external coding agents
  (Claude Code, Codex, Cursor) create, edit and verify folio decks as tool
  calls, instead of driving the CLI. *(Claude, 2026-10-28 — approved)*
- **No second implementation**: the server calls the **same core/server
  functions the CLI calls**, reusing `@folio/core` and `@folio/server`, and the
  CLI's own command modules where they are the single implementation. Do not
  copy their logic into the MCP package. *(Claude, 2026-10-28)*
- **Tools mirror existing CLI verbs**: at least list decks, read a slide,
  write/patch a slide, shot, check, comments; each MCP tool maps to its CLI
  verb one-to-one. *(Claude, 2026-10-28)*
- **Refusals name what was missing**: a tool that cannot run (missing
  Chromium, missing pack, missing deck) returns an error that names the exact
  missing thing and the command that fixes it — never a stack trace.
  *(Claude, 2026-10-28; the user's standing rule in `workers.md`)*
- **Spec file first** — this file. *(Claude, 2026-10-28)*

## Behaviour

- The server speaks **MCP over stdio**: JSON-RPC 2.0 messages, one per line.
  It answers `initialize`, `notifications/initialized`, `tools/list`,
  `tools/call` and `ping`. It does not open a port; stdin and stdout are the
  only channel. The handshake reports the tool capability and a name of
  `@folio/mcp`.
- **One tool per CLI verb**, named after the verb so an agent can read the map:

  | Tool | CLI verb | Calls (the same functions the CLI calls) |
  |------|----------|-------------------------------------------|
  | `init_deck` | `folio init-deck <dir> [--template P@V] [--title T]` | `createDeck` + `EXPORT_FOLIO_TOML` (writes the minimal `folio.toml` when missing) |
  | `list_decks` | the deck list (`GET /api/decks`) | `Workspace` + `deckRow` + `freshManifest` + `deckSummary` |
  | `list_slides` | `folio slide list <deck>` | `FolioApp` + `manifestEntry` + `warnings.deckWarnings` + `summarize` |
  | `read_slide` | `folio show <deck>/<id>` | `DeckStore.readSlide` |
  | `new_slide` | `folio new <deck> --template --props` | `packOf` + `slideWriteGuard` + `DeckStore.newSlide` |
  | `patch_slide` | `folio patch <deck>/<id>` | `slideWriteGuard` + `DeckStore.patchSlide` |
  | `pack_import` | `folio pack import <folder|git-url> [--into WORKSPACE]` | `loadPackDir` + `archive` + `toPosix` (a git URL is cloned first) |
  | `check` | `folio check <deck>` | `openPrintPage` + `warnings.slideWarnings` + `summarize` |
  | `shot` | `folio shot <deck>` | `openPrintPage` + `page.screenshot` |
  | `deck_export` | `folio deck export <deck> [--out F.folio.zip]` | `defaultDeckArchive` (the Download menu's archive), written to `out` or returned as base64 |
  | `list_comments` | `folio comments <deck>` | `listComments` + `rankOf` |
  | `read_comment` | `folio comment show <cid>` | `readComment` |
  | `reply_comment` | `folio comment reply <cid>` | `CommentService.reply` |
  | `add_review` | `folio review add <deck>` | `createReview` (`spec/comments/reviews.md`) |
  | `list_reviews` | `folio review list <deck>` | `listReviews` + `parseCites` |

- Each tool takes a `deck` reference (a deck folder, a folder name under
  `decks/`, or a token) and an optional `workspace` root; when `workspace` is
  absent the current folder is used, exactly as `findWorkspace` walks up to a
  `folio.toml`. `read_slide` and `patch_slide` take `<deck>/<slide>` in one
  `deck`/`slide` pair, matching the CLI's `deck/slide` split.
- **`patch_slide` accepts slot names as patch paths**, so an agent writes the
  same names it gave `new_slide`. An op whose `path` (or `from`) is a slot
  name is mapped to the slide-document path before the patch is applied: a
  leading `/slot-name` (`/body`) or a `props.<slot>` (`props.body`) addresses
  `/elements/<root>/props/<slot>`, with `<root>` the slide's `spec.root` and
  the slot RFC 6901-escaped through `pointerToken`. A path that already starts
  with `/elements` or `/root` is left as a slide-document path, so the raw
  form keeps working. The mapping reuses `@folio/core`'s `slotPointer` (the
  helper `setSlotOp` uses to build the same path); the handler then calls
  `DeckStore.patchSlide` with the translated ops — never its own patch logic.
- **`list_decks` and `list_slides` separate findings by severity, like the CLI**:
  each deck and each slide returns `warnings: { error, warning, note }` from
  `summarize` over its active findings — never one number that counts notes as
  warnings (`folio slide list` returns the same three counts as `counts`).
- **Write tools refuse before writing** with the same guard the CLI uses:
  `new_slide` and `patch_slide` run the slide through `slideWriteGuard`
  (`slideWriteRefusal`) and return the same 422 wording — an unknown slot
  lists the layout's slots, a wrong value names the expected shape, an unknown
  hook input names `folio hook show <pack>/<hook>`. A stale revision returns
  the CLI's 409 wording (`slide <id> is at <rev>, not <ifRev>`), a missing
  slide the 404 wording.
- **`check` and `shot` launch Chromium** on the machine folio runs on, through
  the same server functions the CLI's `check` and `shot` call
  (`openPrintPage`, `warnings.slideWarnings`, `summarize`, `page.screenshot`).
  They are not run on the login node; a machine without Playwright gets a
  refusal naming the install command (`pnpm add -w playwright@1.62.1 &&
  pnpm exec playwright install chromium`). `check` returns the warnings as
  structured data plus the `error/warning/note` summary; `shot` returns one
  base64 PNG per chosen slide (default: every slide), the MCP-shaped form of
  the CLI's PNG-per-slide output.
- **Comments** reuse `listComments`/`readComment`/`CommentService.reply`
  exactly as `folio comments`/`comment show`/`comment reply` do, without a
  server and without screenshots (no Chromium): a reply writes the message and
  leaves screenshots to `folio comment reshoot`.
- **`init_deck`, `pack_import` and `deck_export` bootstrap and ship a deck.**
  `init_deck` makes a deck folder with a minimal `deck.json` by reusing
  `createDeck`, and writes the minimal `folio.toml` (`EXPORT_FOLIO_TOML`) when
  no workspace holds the folder, exactly as `folio init-deck` does; without a
  `template` it uses the built-in `plain@1`, and a missing pack is refused with
  `createDeck`'s wording naming the packs there are. `pack_import` validates a
  pack folder (or a git URL, cloned with `git clone --depth 1`) through
  `loadPackDir`, installs it under `templates/<name>` and moves a replaced pack
  to `templates/.archive` with `archive`, the same functions `folio pack import`
  calls; without a workspace it refuses naming the `into` argument (or
  `folio init-deck`). `deck_export` produces the `.folio.zip` archive through
  `defaultDeckArchive` — the same function the Download menu's
  `POST /<deck>/export-folio` calls — and returns its bytes as base64 plus the
  manifest, or writes it to `out` when the agent names a file (refused when
  that file already exists, as the CLI refuses to replace a file).
- A tool result is `{ content: [{ type: "text", text }] }` with `text` the
  JSON of the result. A tool that cannot run returns `{ isError: true, content:
  [{ type: "text", text: <refusal> }] }`; a malformed request or unknown
  method returns a JSON-RPC error object. Refusals are one message naming the
  missing thing and the fix, never a stack trace.
- Every write is the CLI's write: atomic, revision-checked, logged under the
  worker name the tool received (default `mcp`), and visible to a running
  server's watcher the same way any CLI write is.

## Never

- Copying CLI command logic into the MCP package (a second `new`, `patch`,
  `check` or `shot`). The MCP handlers call `@folio/core`/`@folio/server`
  functions directly; `check`/`shot` call the same `openPrintPage` the CLI
  calls, and the CLI's presentation glue (report text, contact sheets, the
  shot manifest, `--changed`) is not re-implemented — the MCP tools return
  structured values instead.
- A second validator: `new_slide`/`patch_slide` use `slideWriteGuard`, never a
  hand-rolled schema check.
- Printing a stack trace or `Unrecognized key "x"` without what is allowed.
- Launching Chromium on the login node, a fixed port, or a long-lived server.
  The MCP server itself opens no port; only `check`/`shot` start an in-process
  loopback server for the duration of one render, as `headless.ts` does.
- Touching `packages/cli/src/commands.ts` or `deckcmds.ts` (folio-w11's files)
  or the editor's Slide tab.
- Adding `@modelcontextprotocol/sdk`: the JSON-RPC framing is implemented by
  hand, so no new dependency and no licence to record.

## Status

- Built and running; `init_deck`, `pack_import` and `deck_export` are added
  (2026-10-28) so an agent can bootstrap a deck, install a pack and ship a
  deck without the write tools needing one to already exist.
- `check` and `shot` return structured results (warnings and base64 PNGs)
  rather than the CLI's printed report and files; the renderer and the warning
  wording are shared, the presentation is not. This is the intended MCP shape
  and is recorded here rather than under "Never" because the tool still maps
  one-to-one to its verb.

## Where it lives

`packages/mcp/` (name `@folio/mcp`, added to the root `tsconfig.json`
references and the pnpm workspace), importing `@folio/core` and `@folio/server`.
The slot-name-to-path helper `slotPointer` lives in `packages/core/src/patch.ts`
beside `setSlotOp` and `pointerToken`.
`spec/README.md`'s table gains an entry for this file.

## Checks

`packages/mcp/test/` (vitest, pure parts only, no Chromium):
`protocol.test.ts` (JSON-RPC framing: `initialize`, `tools/list`, `tools/call`
dispatch, error objects for malformed requests and unknown methods),
`tools.test.ts` (every tool has a name, a description naming its verb and an
`inputSchema`; the CLI-verb map is complete), `refusals.test.ts` (a missing
deck, missing pack, missing slide, missing comment and missing Chromium each
name the missing thing and the fixing command), `handlers.test.ts`
(`list_decks`, `list_slides`, `read_slide`, `new_slide`, `patch_slide`,
`pack_import`, `deck_export`, `init_deck`, `list_comments`, `read_comment`,
`reply_comment` against a temporary workspace and deck; a refused `new_slide`
writes nothing and names the allowed slots, `pack_import` refuses without a
workspace and `deck_export` refuses a missing pack and an existing file; a
`patch_slide` op path of `/slot` or `props.slot` patches the slot, while an
`/elements/...` path stays raw). `core.test.ts` (or `patch.test.ts`) covers
`slotPointer` and `setSlotOp` path building.
The acceptance command is `pnpm typecheck && pnpm test` in this worktree.
