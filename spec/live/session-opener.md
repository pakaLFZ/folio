# Live: opening a page from a plain ssh terminal

## Demand

- "on non vs code ssh it need to pop browser the moment the command is put in" *(user, 2026-11-29, for tabula, paperbank and folio, after `tabula` sat silent for 25 s in a plain ssh terminal: every VS Code socket on the machine was asked in turn, five live ones never answered, 5 s each, and nothing opened)*.
- The opener, `folio connect` and the ssh advice below were in the installed build (`0.1.5-master.da8dbc2-ssh-opener`) before any source held them; their source was read back from that build on 2026-11-29 *(from code)*.

## Behaviour

- **Plain ssh terminal**: `SSH_CONNECTION` or `SSH_TTY` set, no `VSCODE_IPC_HOOK_CLI`, `TERM_PROGRAM` not `vscode` (`plainSsh`, `packages/cli/src/sshline.ts`). There `folio`, `folio open`, `serve --open` and `folio restart` ask `folio opener` on the user's machine at once and never ask VS Code: a VS Code window elsewhere is not the screen the user typed on.
  - The ask: `POST http://127.0.0.1:<port>/open` with {"token", "url"}, `<port>` and the secret from `~/.folio/opener.json`, at most 2 s. The url is the page on the server's own port as `http://localhost:<port>/...`, which the session's `LocalForward` carries.
  - Answered: `opened http://localhost:4320/ in your own browser through your ssh session`.
  - Not answered: at once, the `ssh -L` line, `folio connect`, and the one-time setup: keep `folio opener` running on your machine, and give this host's block of its `~/.ssh/config` `LocalForward <port> 127.0.0.1:<port>` and `RemoteForward <channel port> 127.0.0.1:4329`, then reconnect (exit 1 for `folio open`).
- **VS Code terminal**: as `vscode-open.md`, then the opener when VS Code does not answer.
- `folio opener [--port N]`, on the user's machine: listens on `127.0.0.1:4329`, opens only `http://localhost:N/...` or `http://127.0.0.1:N/...`, 403 on a wrong secret, 400 on any other address. `folio opener setup <ssh-host>` makes the secret, writes `~/.folio/opener.json` on the host with the channel port `40000 + uid % 20000`, and prints the ssh config lines (folio 4320, tabula 4321, paperbank 8890, and the `RemoteForward`).
- `folio connect <ssh-host> [workspace]`, on the user's machine: starts or finds folio on the host (`FOLIO_NO_OPEN=1 folio`), forwards its port, opens the deck list here; Ctrl-C closes the forward.
- tabula and paperbank ask the same opener with the same secret, by the same rule.

## Never

- Walking every VS Code socket on the machine from a plain ssh terminal before the opener.

## Status

- The browser pops from a plain ssh terminal only once the user's ssh config carries the `RemoteForward` and `folio opener` runs on their machine.

## Where it lives

- `packages/cli/src/sshline.ts`, `sessionopen.ts`, `openercmd.ts`, `connectcmd.ts`, `opencmd.ts`, `homecmd.ts`.

## Checks

- 2026-11-29 by hand on Fornax: `folio opener` in a scratch home with a recording `xdg-open`; `folio open`, `tabula serve --open` and `paperbank open` in a plain ssh environment each had their page opened through it within a second; without the channel each printed the setup at once.
