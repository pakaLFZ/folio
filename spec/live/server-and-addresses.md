# Live: one server, one address per deck

## Demand

- The slides sit on the server (Fornax); the user views them in a local
  browser through ssh or VS Code port forwarding, and wants to see edits in
  real time. *(user)*
- Use a standalone repo like `~/cavitas`; this one is `~/folio`. *(user)*
- "learn from cavitas that each deck uses its own 8 digit hash after the server
  node so that multi deck can be opened at same time and optimize multi deck
  opening sync / stream." The user said 8 digits; follow the user.
  *(user, 2026-10-12)*

## Behaviour

- `folio serve <workspace>` serves every deck of the workspace from one
  process, bound to `127.0.0.1` on the first free port of 4310 to 4313, so one
  `ssh -L 4310:localhost:4310` (or VS Code's own forward) reaches everything.
  The port taken is recorded in `.folio/server.json` with the process id.
  `--port N` starts the band at N instead; `--port 0` takes any free port the
  system picks (the checks use it, so any number of servers run side by side).
- Each deck is at `/<deck8>/`: 8 lowercase hex digits, the blake2s of a random
  id created once in `deck.json`. A restart, a rename or a move keeps the
  address; two decks with one token are refused, naming both folders.
- `/` lists every deck (slides, open comments, warnings); `/inbox` is the board
  across decks; `/<deck8>` without a slash redirects.
- The page carries a bootstrap with the base address, the manifest, the pack
  and the first slides, so the first paint is already right; every client
  address is built from the base, never from `location`. The same bootstrap
  is served as JSON at `/inbox/boot` and `/<deck8>/boot` for the board and
  editor moving between each other in place; a deck's carries the slide named
  by `?slide=` beside the first slides.
- A deck created while the server runs is mounted at once.
- Writes from a browser are accepted from a loopback Origin on any port (a
  forward) or the server's own host; a request without an Origin (CLI) is
  accepted.
- `--expose` binds every interface and mounts the whole app behind a random
  path printed once; the deck token is a name, never a password.

## Never

- An ephemeral port: a forward set up once would stop working at restart.
- A token that changes at restart (cavitas's per-session token): a bookmark or
  a link in a comment must keep working.
- An Origin check that refuses a forwarded `localhost` (open-slide's guard
  does, and refuses proxied saves).

## Where it lives

`packages/server/src/server.ts`, `httpkit.ts`, `workspace.ts`, `app.ts`,
`packages/core/src/ids.ts`, `packages/cli/src/serve.ts`.

## Checks

`e2e/flood.mjs` (tokens unchanged across a restart is checked beside it in
`run-all`), `e2e/multitab.mjs`.
