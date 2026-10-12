# folio

An agent-first slide framework. Slides are JSON files filled into portable template packs; a browser shows every edit live, reports text that overflows its slot, draws figures from plot hooks, and carries region comments that agents read and answer. Output is PDF.

Built on [json-render](https://github.com/vercel-labs/json-render) (the catalog, the flat spec, JSON Patch). Licence: Apache-2.0.

## Run it

```sh
pnpm install
pnpm build:web
node packages/cli/bin/folio.mjs serve .          # http://localhost:4310, every deck under /<deck8>/
```

On a remote machine, forward the port once: `ssh -L 4310:localhost:4310 host`, or let VS Code Remote-SSH forward it. The server tries 4310 to 4313 and records the one it took in `.folio/server.json`.

Machine-specific settings go in `folio.local.toml` (git-ignored), for example the interpreter hooks run with:

```toml
[runtimes]
python = "/path/to/python"
```

## For agents

Start with the instructions generated from the deck's pack; they list every layout, slot, line limit, character rule and hook input:

```sh
folio prompt decks/example
```

| Task | Command |
|---|---|
| Add a slide | `folio new decks/D --template note-figure --worker w1 [--props JSON]` |
| Change a slide | `folio patch decks/D/s003 patch.json --rev REV --worker w1` (RFC 6902; exit 3 on a stale revision) |
| Read a slide | `folio show decks/D/s003` |
| Check everything | `folio check decks/D [--json|--sarif|--format github]` (exit 0; `--max-warnings N`, `--fail-on new`) |
| See what stands | `folio status` (open comments first, then counts and warnings) |
| Make the PDF | `folio pdf decks/D [--out F]` |
| Take the next task | `folio comment next --worker w1` |
| Answer a comment | `folio comment reply CID "text" [--attach FILE] [--answered] --worker w1` |
| Wait for the user | `folio comment watch CID --worker w1 --until-reply` |
| Search any comment | `folio comment search "QUERY" [--deck D] [--slot X] [--status open,held,resolved] [--author A] [--since DATE] [--json]` (every deck and status, the whole chat and file names) |
| Read a whole chat | `folio comment show CID [--json]` |
| Ask the user a decision only they can make | `folio ask decks/D --file q.json --worker w1` (prints the id; kinds single, multi, text, long) |
| Read or wait for the answers | `folio answers decks/D QID [--wait] [--timeout S]` (JSON); `folio ask --withdraw QID` |
| Hook jobs | `folio queue`, `folio queue resume HOOK`, `folio run-hook decks/D/s003/fig:a` |
| Accept a warning | `folio ack ID --reason "..." [--until DATE]` |
| Packs | `folio pack schema | check DIR | export DECK | import DIR` |

Text never shrinks to fit. A slot that holds more lines than its limit is a warning (`FOLIO-OVF-001`); shorten the text. Every code is listed in [docs/warnings.md](docs/warnings.md).

Python workers can use `folio_client` (`python/`), which speaks the same HTTP API; plot hooks use `folio_hook`.

## Layout

| Path | What it holds |
|---|---|
| `packages/core` | Pure logic: pack schema, catalog and prompt, warnings, overflow, hooks, queue decisions, comments, inbox, stream helpers |
| `packages/server` | HTTP, SSE, file watchers, deck files, hook runner and queue, comments, screenshots |
| `packages/cli` | The `folio` command |
| `packages/web` | The editor, the print page and the inbox board (React, Tailwind, json-render) |
| `python/` | `folio_hook` for hook scripts, `folio_client` for Python workers |
| `templates/nus-icl` | The first pack: theme, layouts, fonts, marks, the `line-plot` hook |
| `decks/` | Decks: `deck.json`, `slides/<id>.json`, `comments/`, `.folio/` (state) |
| `e2e/` | Browser and CLI checks; `e2e/fixtures/decks` are the decks they copy, `e2e/workspace` the hook test workspace |
| `spec/` | Every feature as the user described it: demand, behaviour, rejected designs, status, checks |
| `PLAN.md` | The design and every requirement in the user's words |

## Checks

```sh
bash e2e/run-all.sh             # every check in parallel, each on its own workspace copy and free port
bash e2e/run-all.sh board chat  # only the checks named
node e2e/<name>.mjs             # one check alone; it serves its own copy of e2e/fixtures/decks
pnpm test                       # core unit tests
```
