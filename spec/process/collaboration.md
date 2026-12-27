# Process: how the user and Claude work on folio

## Demand

- "for the following task, u ask subagents to do" *(user, 2026-10-12)*
- "each task one agent not one agent in total" *(user, 2026-10-12)*
- "multi agent is for things to work in parallel more agents now"
  *(user, 2026-10-12)*
- "fuck this lock. if the lock bothers testing, then dont test"
  *(user, 2026-10-12)*
- "make sure the test is desigend to work in parallel and fast"
  *(user, 2026-10-12)*
- "install so that I can try it while u test it" *(user, 2026-10-12)*
- "tell me when all things r done" *(user, 2026-10-12)*
- "again right now none of the subagent should test their stuff if testing
  involves waiting. they can write test script." *(user, 2026-10-12)*
- "from now on for simple task u ask sonnet to do" *(user, 2026-10-12)*
- "try avoid use the same subagent over and over again as this serves as context
  refresh for cost saving as well" *(user, 2026-10-12)*
- "when suabgents do the same thing or very closely related, yes pls use the same
  subagent" *(user, 2026-10-12)*
- "update the collabroation method we are having the default method and save
  in spec now" *(user, 2026-10-12)*
- "u see, in some cases I sent comments and u are not aware of it, consider
  ask agents to set monitor (ie, make folio have default skill so that agents
  can follow" *(user, 2026-10-13)*
- "make folio's e2e much faster" *(user, 2026-10-14)*: one full run took
  ~10 min for 54 checks on Windows (12 cores, 6 at a time) and browser checks
  timed out under that load. Asked for, in order: build the server and CLI
  once to JavaScript instead of `tsx` per check; one shared headless Chromium
  with a fresh context per check; each check's wall time in the summary,
  slowest first; and anything else big and cheap.

## Behaviour

This is the default way of working on folio, for every request, unless the
user says otherwise.

### How the user asks

- The user sends a screenshot of the running editor, marked up, with a few
  words. The marks have fixed meanings:
  - **red stroke or red box**: remove that thing ("red means remove");
  - **blue circle with an arrow**: move it to where the arrow points;
  - **blue circle alone, or a circle with a word** ("better design this",
    "this is weird", "this mergin is weird"): redesign that part, or fix its
    spacing, following the words.
- Claude reads every mark in the picture and names each one in the reply. A
  mark that can be read two ways is resolved by a stated interpretation,
  carried out at once; the user corrects it if it is wrong. Claude does not
  stop to ask.
- A mark that would remove something the user asked for earlier (for example
  a struck-through follow bell) is followed, and the reply says what was lost
  and where the capability still lives.

### Who does the work

- **One agent per task, all at once.** Each request becomes its own subagent,
  launched immediately in its own git worktree (`isolation: "worktree"`),
  branched from the latest `master`. Tasks are not merged into one agent,
  and they are not held back to be sequenced by dependency; overlaps are
  resolved when merging.
- A request that arrives while agents are running gets a **new** agent of its
  own, even when it touches the same files as a running one. The brief names
  the sibling so the diff stays small, and overlaps are resolved at merge.
  A request that is the same work or very closely related to what a
  running or just-finished agent did (a follow-up fix to its own change) goes
  back to that agent with SendMessage. Anything else gets a fresh agent: a
  fresh context is cheaper than a long accumulated one.
- Each agent's brief says:
  - the user's words, quoted;
  - what each mark means;
  - what its siblings are changing at the same time, so it keeps its diff
    small in the files they share;
  - the rules from `CLAUDE.md`;
  - that the spec is updated first;
  - that it must not launch agents itself.
- **Model by size.** A simple task (a removal, a spacing or alignment fix, a
  label, a one-file change) goes to a Sonnet agent (`model: "sonnet"`). A task
  that designs something new, spans server and web, or changes data goes to
  the default model.
- Claude stays the only writer in `/home/li.fuzhi/folio`. Agents never write
  there.
- **Whoever works on a deck keeps a watch on the user.** Claude, or any agent
  writing or fixing slides (not folio's own code), follows the folio skill
  (`skills/folio-deck/SKILL.md`, installed with `folio skill install`): its first
  step is `folio watch --deck <deck>` under the Monitor tool (or `--once` in
  the background, re-armed with `--since`), and every line it prints, a
  comment, a follow-up or submitted answers, is read, assigned, done and
  replied to before the task goes on. A long one is assigned for later
  (`folio comment assign <cid> <worker>`) and replied to only when it is done:
  any reply moves it to Your turn (`spec/live/watch.md`).

### How an agent checks its work

- `pnpm build:web`, `pnpm test` and `tsc -b`, always.
- Its browser checks run on its own isolated server: a temporary copy of the
  decks it needs, on a free port. Nothing queues behind a shared lock, and no
  check touches the repository's `decks/`.
- **No agent runs a test that involves waiting**, whether on a lock, a
  shared port, another agent's server or a queue. It writes or updates the
  test script in the file instead, and says so in its report. The full suite
  runs once on the merged result.
- It commits on its branch with a plain message, never mentioning Claude or
  AI, and with no trailer.
- It reports:
  - its branch and commit;
  - what changed;
  - each check's result;
  - every judgement call;
  - anything not done.

### How the suite runs fast

- `bash e2e/run-all.sh` first bundles the CLI and the server it starts into
  one JavaScript file with esbuild (`e2e/lib/build.mjs`, under 0.2 s, into
  the ignored `scratch/build/`), every run, so it is never stale; each check
  gets its path in `FOLIO_E2E_BIN` and starts `folio` with plain `node`
  (about 0.3 s a command against 0.7 s through `tsx`). npm packages stay
  outside the bundle, and each source keeps its own `import.meta.url`, so
  packs, docs, skills and `python/` resolve as from `src/`.
  `node packages/cli/bin/folio.mjs` is unchanged.
- It then starts one headless Chromium (`e2e/lib/browser.mjs`) and passes its
  endpoint in `FOLIO_E2E_BROWSER`; a browser check is started with
  `--import ./e2e/lib/browser.mjs`, which turns its `chromium.launch()` into
  a connection to that browser. Every `newPage`/`newContext` is a context of
  its own (viewport, scale, permissions are per context), closed with the
  check's `browser.close()`. A download is read with `downloadBytes`
  (`e2e/lib/page.mjs`), since `download.path()` throws on a connected
  browser. The browser stops when the run ends, or within a second of the
  run being killed.
- A check that uses `navigator.clipboard` launches its own browser even in a
  full run: one browser has one clipboard for all its contexts, and two such
  checks overwrote each other's copies (2026-12-26).
- `node e2e/<name>.mjs` alone still uses `tsx` and launches its own browser.
- The summary repeats every check's line sorted slowest first, after the
  per-check lines as they end.
- Vitest runs with `isolate: false` and at most 8 workers: each worker
  imports a module once for all its files.
- A wait in a check is for a condition (a stream open, a page still), except
  where the check asserts that something does not happen, or the PLAN fixes
  the count (warm against spawn over 20 runs).
- The CLI's own Chromium (`folio shot`, `check`, `pdf`) is not shared: its
  launch is 65 to 80 ms of a command that takes 1.5 to 6 s.

### How the work comes together

1. Claude merges each branch into `master` as it arrives. If the user names a
   priority, that branch is merged first. Conflicts are resolved by keeping
   both sides' intent: spec lists are joined, and code that both sides
   changed is rebuilt to hold both changes. The web package is type-checked
   after every merge.
2. When a batch is merged, Claude:
   - rebuilds the web app;
   - restarts the user's live server on port 4310, stopping the old one by
     its PID and confirming it is gone, so the user can try it while the
     tests run;
   - then runs the whole suite, in parallel and isolated.
3. A failing check is diagnosed into one of three causes, and the report
   says which:
   - test residue;
   - real breakage from a merge;
   - an assertion the user's newer demand outdated.
4. The user hears about outcomes, not plumbing.
   - A short line goes out when a batch is handed to agents.
   - Interim agent notices get one line or nothing.
   - The full report comes when everything asked for is merged, checked and
     live. It says what changed in the user's words, any judgement calls
     made on their behalf, and anything that still fails.

### The spec and the record

- Every request is written into the right `spec/` file before its code: the
  user's words quoted with *(user, date)*, the behaviour, and the rejected
  design under **Never**. Where a newer demand overrides an older line, the
  older line is rewritten and marked as superseded.
- Commits never mention Claude or AI.

## Never

- One agent carrying many unrelated requests in turn.
- Holding tasks back to run them one after another.
- A lock or a fixed port that makes agents wait on each other's tests.
- Tests that read or write the repository's real decks, or that touch the
  user's server on 4310.
- Asking the user what an obvious mark means instead of stating the reading
  and acting on it.
- Reporting progress of each agent's internals to the user.
- Working on a deck without a watch on the user's comments, so a comment
  waits until someone happens to list them (two did, 2026-10-13).
- A check that reads a browser download by `download.path()`, or waits a
  fixed time for something it could watch for.
- Adding a component or section to the editor's Slide tab that the user did
  not explicitly ask for (other places in the UI may gain controls): "I feel
  like u love to add more componentto this slide tab. dont add stuff without
  my explicit permission and remove the red boxed thig"; "no no u can add
  other stuff, just not in the slide tab, in other places u can" *(user,
  2026-10-13)*.

## Where it lives

This file; `CLAUDE.md` points here. The test harness that makes parallel
checks possible is described in `CLAUDE.md`'s check line and in `e2e/`:
`e2e/run-all.sh`, `e2e/lib/build.mjs`, `e2e/lib/browser.mjs`,
`e2e/lib/server.mjs` (`bin`), `e2e/lib/page.mjs`, `vitest.config.ts`.
