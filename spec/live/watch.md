# Live: the agent's watch on the user, and the folio skill

## Demand

- "u see, in some cases I sent comments and u are not aware of it, consider
  ask agents to set monitor (ie, make folio have default skill so that agents
  can follow" *(user, 2026-10-13)*. Two comments (one on a slide region, one a
  follow-up in an existing thread) sat unseen that day: the agent was working
  on something else and noticed only when it happened to run `folio comments`
  or `folio inbox`.

## Behaviour

### `folio watch`

- `folio watch [path] [--deck D] [--for comments,answers,viewing] [--since TIME]
  [--once] [--timeout S] [--json]` runs until killed and prints **one line per
  thing the user did that an agent should act on**, across every deck of the
  workspace or only `--deck D`:
  - `comment`: the user made a new comment;
  - `message`: the user wrote in an existing thread, whatever its status
    (an answered one goes back to the Queue on the user's message; a held one
    stays held; a resolved one must first be reopened in the browser, which
    the user's message then follows);
  - `reopened`: the user moved an answered, held or resolved comment back to
    the Queue without writing;
  - `held`: the user put a comment on hold (stop working on it);
  - `answers`: the user submitted a questionnaire (each round is one line);
  - `viewing` (only with `--for viewing`): the user's most recently active
    visible tab moved to another deck or slide. Selection and focus changes
    are not reported.
- `--for` defaults to `comments,answers`. `comments` covers `comment`,
  `message`, `reopened` and `held`.
- Each line names the time, the kind, the id, the deck as `decks/x`, the
  slide, the slots (or `whole slide`), the author, the text cut at 200
  characters with `...`, and the exact command that reads it in full:
  `2026-10-13T09:12:03.120Z message c7f3a2 decks/talk s004 [title, fig:a] user: "make the arrow red" -> folio comment show c7f3a2`.
  With `--json` the same fields are one JSON object per line:
  `{at, kind, id, deck, slide, slots, author, text, read}`.
- Only the user's own actions print: never an agent's comment, reply,
  `--answered`, assignment or questionnaire, and never the screenshots a
  server attaches after a message. The user is the workspace's
  `[workspace] user` (default `user`).
- With a server running it follows the workspace stream (`/inbox/events`),
  so a line appears within a fraction of a second; on a `resync` or a server
  restart it re-reads the files once and goes on. Without a server it reads
  the files every 3 seconds, and picks up the stream as soon as a server
  starts. Viewing needs a server; without one it is silent.
- It prints nothing else on stdout: no heartbeat, no banner, no "still
  watching". Problems go to stderr.
- `--once` exits 0 after the first line, for a background waiter that is
  re-armed after each event. `--since TIME` (the time at the start of a line,
  or any ISO time) first prints everything the user did after it that the
  files still show (new comments, messages, submitted answers), so a waiter
  re-armed with the last line's time loses nothing in between.
- Exit codes: 0 after `--once` printed its line, or when the stream is
  stopped by a signal; 2 for a usage error (an unknown deck, an unknown
  `--for` kind, a bad `--since`); 4 at `--timeout` with nothing printed.

### The folio skill

- folio ships a Claude Code skill, `skills/folio/SKILL.md` (`name: folio`),
  that every agent working on a folio deck follows: arm the watch first
  (`folio watch --deck <deck>` under the Monitor tool, or `folio watch --once`
  in the background, re-armed with `--since`; without background tools,
  `folio inbox --status queue` before and after every step), and on each line
  read the comment, assign it, act, reply with `--answered`, and say in one
  chat line what was done. It also carries the working loop (`folio prompt`,
  `folio viewing`, `folio shot --sheet`, `folio check`, `folio ask`).
- `folio skill install [--project | --user] [--force]` copies it to
  `<workspace>/.claude/skills/folio/` (the default) or
  `~/.claude/skills/folio/`. An installed copy that differs from the shipped
  one is not overwritten without `--force`; the refusal prints the lines that
  differ (`-` installed, `+` shipped) and the command that replaces it. An
  identical copy is reported as already installed. `folio skill show` prints
  the shipped skill.
- `folio init-deck` and `folio serve` print one line when neither the
  workspace nor the user's home holds the skill:
  `agents: install the folio skill so they keep a watch on your comments: folio skill install`.
- `folio prompt` ends with: "Keep a watch on the user's comments: `folio
  watch --deck <deck>` (see the folio skill)."

## Never

- An agent finding the user's comments only by chance, when it happens to
  list them.
- A watch that prints the agent's own messages, so an agent replying wakes
  itself.
- Heartbeat, banner or "nothing new" lines: a monitor turns every stdout line
  into a notification.
- A watch that reports the user's unsent drafts: drafts live in
  `.folio/drafts/` so that agents never see them (`opening-a-comment.md`).
- A second event stream or a second poller beside the existing ones: the
  watch reads the same `/inbox/events` stream as `folio comment watch` and the
  same `/api/viewing` long poll as `folio viewing --wait-change`.

## Status

Built 2026-10-13. Whether the user wants the hint on `serve` once per start
or not at all is not yet confirmed.

## Where it lives

`packages/core/src/watchevents.ts` (what counts as an event, and its line),
`packages/cli/src/eventwatch.ts` (`folio watch`), `packages/cli/src/skillcmd.ts`
(`folio skill`, the hint), `skills/folio/SKILL.md`,
`packages/core/src/catalog.ts` (the prompt line).

## Checks

`packages/core/test/watchevents.test.ts` (a user's comment and follow-up
print, an agent's reply and a screenshot update do not, reopen and hold,
answers, `--since` backlog, truncation, the line format, `--for` parsing);
`packages/cli/test/skillcmd.test.ts` (install to a temp HOME and workspace,
refusal naming the diff, `--force`); `e2e/watch.mjs` (against a test server:
a user's comment posted over HTTP prints one line within 2 s, an agent's
reply prints nothing, the user's follow-up prints one line, `--once` exits 0
after one event, an answered questionnaire prints one line, and with no
server the polling watch still reports a comment written to the files).
