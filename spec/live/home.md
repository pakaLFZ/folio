# Live: `folio` alone opens home

## Demand

- "consider after install making folio the command to open home"
  *(user, 2026-10-14)*; "design, then publish" *(user, 2026-10-14)*.
- "make it automatic" *(user, 2026-10-14)*, after `folio` opened a page in
  VS Code that loaded forever: the home server had taken 4310, where VS Code
  still held a stale forward from an earlier server.
- Design choices *(2026-10-14)*: the default workspace is
  `~/Documents/folio`, or `~/folio-decks` where there is no `Documents`
  folder; installing never downloads Chromium (`folio doctor` names the
  command).
- "can u make the code first run auto install this, and show progress bar if
  possible" *(user, 2026-10-15)*, about the Chromium download: a fresh
  `pip install folio-deck` or npm install needed
  `python -m playwright install chromium` / `npx playwright install
  chromium` by hand, and `folio doctor` failed until it was run.

## Behaviour

- `folio` with no arguments, in a terminal:
  1. takes the workspace holding the current folder (the nearest
     `folio.toml` upwards); outside any, the default workspace,
     `$FOLIO_HOME` when set. A default workspace that does not exist yet is
     made with a `folio.toml` and the shipped `lectern` pack, and says so.
     Its `folio.toml` sets `[server] port = 4320`, so the home server's band
     (4320 to 4323) never takes a port that a `folio serve` elsewhere expects;
  1a. when no server is running yet for that workspace, downloads Chromium
     here first, in this terminal, with Playwright's own progress bar
     (`release.md`), so the first PDF, PPTX or shot export does not have to
     do it inside the background server. A refusal (`FOLIO_NO_BROWSER_DOWNLOAD`,
     or the download failing) only prints its message and continues: browsing
     the deck list needs no browser. With `FOLIO_NO_OPEN`
     (the desktop app and `folio connect` start folio with it) nothing is
     downloaded here: no one sees a progress bar, and the wait would look like
     an app that does not start; the first export downloads it instead.
     With `FOLIO_SAY_PID` the server's process id is printed as soon as it
     is launched, so the desktop app can end a server that is still starting.
     With `FOLIO_FIND` (the desktop app on a host) it takes the workspace that
     has decks: `FOLIO_HOME` when it has some, else the fullest one in the
     home folder, two folders deep, else the fullest one a server of the user
     serves elsewhere, never one in a temporary folder; only when there are no
     decks anywhere is one made (user, 2026-12-28: an empty list was shown
     where 55 decks lay in `~/folio-decks`). With `FOLIO_TAKE_OVER` a server
     of an older folio gives its place to this one on the same port; `folio
     watch` and `folio comment watch` go on, and the older one is started
     again if this one does not start (`hostworkspace.ts`, `takeOver`);
  2. reuses the server already running for that workspace, or starts
     `folio serve <workspace>` in the background, its output in
     `<workspace>/.folio/serve.log`, and waits until it answers (at most
     20 s; on failure it prints the log's last lines);
  3. opens the deck list, `/`: on a local machine in the system browser
     (`open`, `xdg-open` with a display, `start` on Windows); in an SSH
     session through VS Code's port forward, checked for a page load and
     moved to a fresh port when the forward reaches nothing
     (`vscode-open.md`); otherwise it prints the address;
  4. returns to the prompt with the server left running, and says
     `folio stop` stops it.
- When standard output is not a terminal (an agent's shell, a pipe), `folio`
  alone prints the usage as before and starts nothing. `folio help` and
  `folio --help` print the usage everywhere. `folio <command> --help` (or
  `-h`) prints that command's usage and exits 0, whatever follows it; a wrong
  invocation still exits 2.
- `folio stop [workspace]` stops the workspace's server (SIGTERM to the
  port holder recorded in `.folio/server.json`, which retires its app),
  waits until the process is gone and says so; exit 1 when none runs.

## Never

- Starting a server or a browser from a non-interactive shell.
- Downloading Chromium during install.

## Where it lives

`packages/cli/src/homecmd.ts`, `packages/cli/src/main.ts`. The Chromium
download itself is `ensureChromium()` in `packages/server/src/playwright.ts`
(`release.md`), called here and before every other Chromium launch (`folio
doctor`'s chromium check, `folio pdf`, `folio shot`/`check`, PPTX export, and
a served comment's screenshots).

## Checks

`packages/cli/test/homecmd.test.ts`: the default workspace is made once with
`lectern` and port 4320; a non-terminal `folio` prints the usage.
`packages/cli/test/opencheck.test.ts`: the checked open stays, moves, or
says how to forward by hand.
`packages/server/test/playwright.test.ts`: `ensureChromium` with an injected
executable-path check and installer — present skips the install, missing
runs it and checks again, a failed install and the opt-out env var each
throw a clear message naming the manual command for the channel.
