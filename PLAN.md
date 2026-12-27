# folio: an agent-first slide framework (plan and hand-over)

**2026-10-30, in-deck hyperlinks.** "update folio, so that it can create in deck hyper link, e.g. go to which page. with context templates" adds links inside a deck: inline `[text](#s012)` / `[text](https://...)` in a slot's markup, and a whole-slot `link` field carried in the slot override, both naming a slide by id (never position). `folio link <deck>/<slide> <slot> --to sNNN|URL` sets and clears it; a click follows in the viewer and present mode (Ctrl/Cmd-click in Edit); the PDF prints an internal `#slide-<id>` link and the PPTX writes a `a:hlinkClick` slide-jump or external hyperlink; a link to a missing slide is FOLIO-LNK-001 and drawn inert. `folio prompt` gains a Links section for every pack. See `spec/slides/links.md`. Status: implemented on `pi/folio-w82`.

**2026-10-18, literal panel labels.** Preserve `(c)`, `(C)`, `(r)` and `(tm)` in slide text and tables. Manrope's default common ligature substitutes `(c)` with a copyright glyph; disable slide-content ligatures while preserving kerning, explicit symbols and editor chrome. See `spec/slides/rich-text.md`. Regression covers Edit, View and print typography and unchanged source strings.

**2026-10-15, LaTeX in text slots.** "ask codex to give folio latex rendering, just like markdown" adds inline `$...$` and display `$$...$$` math to prose markup. KaTeX 0.19.0 (MIT) renders bundled HTML/CSS/fonts; `mathml2omml-plus` 0.6.4 (LGPL-3.0-or-later) converts MathML to native editable Office Math, with a named warning and editable source fallback if conversion fails. The server's HTML bootstrap needs a replacement callback to preserve `$$`. See `spec/slides/latex.md`. Status: implemented on `latex`.

This file is the full hand-over. A new agent can start from here without the conversation that produced it. Nothing has been built yet. The folder holds only this plan and `reference/`.

## 1. What the user asked for (their words, in order)

**First request.** "A framework that can allow me to create page templates, and export to pdf, and better allow me to see changes in real time. Maybe allow me to edit if it's a text box, where the text box has automatic input restriction to avoid overflow. Aim it like ppt alternative but designed for agent. Find equivalent opensource projects."

**Corrections that followed:**

- Overflow is reported as **warnings only**, never a build failure.
- **The font size is kept consistent.** Never shrink text to fit. The idea of shrinking to `fontMin` and then refusing input was rejected.
- A **multi-worker workflow** is needed. This means several agents building **different slides in parallel**. Many writers on one slide is not needed.
- The user wants to **see edits in real time**. The slides sit on the server (Fornax), and the user views them in a local browser through ssh or VS Code port forwarding.
- **Editing must be fast.**
- **Learn the style of https://json-render.dev/.**
- Build on **json-render core**. The user chose this.
- Use a **standalone repo** like `~/cavitas`. This one is `~/folio`, so the name "folio" is the user's choice.
- Output is **PDF only** for now. The existing PowerPoint/COM pipeline stays as it is.
- **Templates.** The user said "there is a template manager" in `deliverables/CLAUDE.md`. That is slidekit's kind catalog: the kinds plus `standards.py`, copied in `reference/slidekit/`.
- For the first slide, "have a taste of" `week-7-ALF-ppts-new/01_co2-movement/01_co2-movement.pptx`, **but do not import it yet**. The deck is in `reference/pptx/`. Only copy its geometry and style by hand. A pptx importer is a later step and needs the user's go-ahead. *Lifted for one purpose on 2026-10-13: "folio's current nus-icl is a bad template"; `nus-icl` v2 was read from this deck and its master, with the user's go-ahead (relayed). The importer is still not built.*
- **The deck template must be portable and generalised.** The user added this at hand-over: "the deck template, of course, should be portable and made to be generalized". See "Portable templates" in section 4. The ALF/NUS look is one theme among many, never baked into folio.
- **Region comments with threads (added 2026-10-12).** The user's words: "select regions in the ppt, and leave comments, and agent will have access to a list of the comment that gave, which include screenshot, involved component, and my message. and it can leave comments to my comments as well, until its resolved and the comment is archived. the comment list for agent, e.g. show during compile or status check." See section 4b.
- **Install impeccable and import cavitas's style (theme).** Both are done; see section 4c. The editor UI chrome (panels, toolbar, comment threads) follows cavitas's design. The slide content follows the deck pack, not cavitas.
- **Plot hooks (added 2026-10-12).** The user's words: "for certain plots, consider allow it to things like a hook, meaning in this template, u do this auto run script to generate the plot, thus agent just need to input what to plot, and if things fucked up there will be warnings and stuff." See section 4d.
- **Hooks for every slot (added 2026-10-13).** The user's words: "Hooks should work for text as well, meaning optional function runs when textbox recieves content", then "Consider change it so that its more general: hook works for everything". Any slot (text, figure, table) may name a hook; see `spec/hooks/hooks.md`.
- **Hook queue management (added 2026-10-12).** The user's words: "because of the hook, consider add multi worker queue management for this hook thing so that one update dont fuck the whole system." See section 4e.
- **Warning standard (added 2026-10-12).** The user asked for a subagent to learn warning-management standards (LSP diagnostics, SARIF and similar). Its report is `WARNINGS.md` in this folder. Two parts were not verified against primary sources: the SARIF enum values (level, kind, baselineState, suppression status), which were written from memory, and the agent-specific example, which rests on press coverage only. Check both before coding. Every warning in folio (overflow, hooks, comments) follows the model recommended there.
- **Central comment management for the user (added 2026-10-12).** The user's words: "consider also add centralized comment management system for user." See section 4f.
- **Python must be executable even though folio is TypeScript (added 2026-10-12).** The user's words: "if the package is a typescript based one, then I still wish it to enable executing python." See section 4g.
- **Per-deck hash in the URL; fast multi-deck open, sync and stream (added 2026-10-12).** The user's words: "learn from cavitas that each deck uses its own 8 digit hash after the server node so that multi deck can be opened at same time and optimize multi deck opening sync / stream." See section 4h. The user said 8 digits; cavitas itself uses 10 (see 4h). Follow the user: 8.
- **Sketch layer for comments (added 2026-10-12).** The user's words: "add a quick canvas when user are in comment mode so that they can draw, put rectangles, draw arrows to help commentin". See section 4b.
- **Comment opens its page with the drawing (added 2026-10-12).** The user's words: "in comment manager, when user clicks a comment, auto go to that page with the draft the user made, e.g. the drawing. design the whole thing pls". See section 4f.
- **File attachments in comments (added 2026-10-12).** The user's words: "make comments image insertable pls", then "ie, comments are file attachable (upload". See section 4b.
- **Inbox as a task board (added 2026-10-12).** The user's words: "can u design it so that its like an industry task trackpad, with held, done, queue, and queue can adjust priority with dragging. so its like multiple column." See section 4f.
- **Followable comments with a tiny chat (added 2026-10-12).** The user's words: "can u , for each comment, make it like followable so that agent can follow it and user can follow it as well, like having a tiny chat inside." See section 4f.
- **Open question, asked at hand-over:** "When I am viewing it, can I also edit? What's the freedom for me to edit?" See section 6. Confirm with the user before building the editing scope.

**Answers given at the start of implementation (2026-10-12).**
- Editing scope: section 6 as proposed.
- Only the user resolves a comment; a worker may set `answered`.
- Licence: Apache-2.0.
- Spike 1b: no comparison with PowerPoint for now ("dont care about ppt for now"). Only the browser and the headless run must break lines identically.
- Run all steps without stopping.
- The first hook follows `.claude/skills/research-plot-style/SKILL.md`, but that style is optional for the package: it ships as a pack-level option, never as folio's default.
- Replies are in English (the user's global rule overrides the Chinese rule below).

## 2. Standing rules that apply (from the user's global and repository instructions)

**Package management and language:**
- Use `pnpm` only.
- Use TypeScript.
- Use Shadcn UI for any interface chrome. Design mobile-first, with a minimum width of 200 px.

**Code size and shape:**
- No production file may exceed 500 lines; split a file once it reaches 400.
- Functions stay under 40 lines.
- Each file, class and function has one responsibility.
- Every function is documented: its parameters, its logic, what it returns, and how it is used.
- No emojis anywhere. The user is on Windows, and these characters break there.

**Core / scratch split.** Core logic takes values and returns values. It has no paths, no file formats, no DOM, no CLI and no printing. Scratch logic, meaning the server, the CLI and the browser, may import core. Core never imports scratch.

**Open source first.**
- Name the maintained open-source project, its licence and its last release before writing new code for a capability.
- Any optional dependency must refuse cleanly, naming the install command when it is missing.

**Server work:**
- Never submit PBS jobs. This repo has no need for the scheduler. The server runs on the login node.
- Never delete anything. Move superseded material into `.archive/<date>_<name>` beside where it lived.

**Talking to the user:**
- Reply in Chinese, with exact terms, numbers and commands in English.
- Never point at a document in place of saying the thing. State the step itself.
- Do not use the words "framing" or "verdict".

**Slide text conventions (from `reference/docs/vocabulary.md` and `deliverables/CLAUDE.md`):**
- Slide text is in the passive voice.
- A caption is one line.
- A subtitle is at most 65 characters.
- Text boxes are addressed by name: `fig:<x>`, `label:<x>`, `caption`, `note`.

## 3. Survey of existing tools

Dates are as of 2026-10-12. Licence and release figures come from the GitHub API. Feature claims come from the docs and were not run, so treat them as weak evidence.

| Project | Licence, release | What it gives | Why it is not enough |
|---|---|---|---|
| **json-render** (vercel-labs) | Apache-2.0, v0.21.0 (2026-09-18), 18.6k stars | A catalog of components with zod schemas, a flat spec, RFC 6902 JSON Patch edits, SpecStream, `catalog.prompt()`, `validateSpec`/`autoFixSpec`, and a react-pdf renderer | No slide or fixed-canvas renderer. No overflow check: `maxLength` exists only as a form-validation rule. No multi-agent story. |
| **open-slide** | MIT, core 2.1.0 (2026-10-09), 9.2k stars | Vite + React. Each deck is one `index.tsx` on a 1920x1080 canvas, with HMR. The inspector edits text by Babel AST splice through `POST /__edit`. PDF via Chrome print. Comments become agent tasks (`/apply-comments`). `open-slide dev --host`. | No named slots, no limits and no overflow check: text past 1080 px is cropped silently. One large `index.tsx` per deck means parallel workers collide. |
| **Typst + Touying + Tinymist** | Apache-2.0, typst v0.15.1 | Deterministic line measurement (`measure`/`layout`). Native PDF. Tinymist browser preview (`--data-plane-host`). | No editing in the browser. |
| **Slidev** | MIT, v53.0.0 | Markdown + Vue, `<AutoFitText>`, PDF through Playwright, `slidev --remote`. | Auto-fit shrinks text, which the user rejected. No overflow report. |
| **Marp, reveal.js + decktape, Quarto, Presenterm, Spectacle** | MIT / BSD | Markdown decks with PDF export. | No slot limits and no in-place editing. |
| **Pretext** (chenglou) | MIT file, npm 0.0.9 | Measures text and line breaks without the DOM. | Pre-1.0. Not needed if overflow is measured in the rendered DOM; see section 4. |
| **Playwright** | Apache-2.0 | Headless Chromium `page.pdf`. | The PDF route. |
| **Liberation Sans** | SIL OFL | Metric-compatible with Arial, the deck theme's font. | Arial itself cannot be redistributed. |

**Rejected:**
- Polotno: commercial licence.
- tldraw: needs a licence key for production.
- Remotion: custom licence.
- mdx-deck: dead since 2023.
- textFit: no licence.
- fitty: shrinks text and was last released in 2020.
- python-pptx for this repo: it has no PDF output.

**Gaps no project covers.** These are what folio adds:
1. An overflow report an agent can read, such as "slide 3, box `note`, 5 lines, limit 4".
2. Per-box line limits declared once in the template and shared by the preview, the editor and the export.
3. One file per slide, so parallel workers never touch the same file.

## 4. Design

**A slide is one JSON file.** It lives at `decks/<deck>/slides/<id>.json` and is a json-render spec. Its root element is one template component, and the props are the slot contents. For example:

```json
{"root":"s","elements":{"s":{"type":"note-figure","props":{
  "title":"ABSTRACT","subtitle":"Both windows are crossed end-on by 1 CO2",
  "note":"ALF has two large cavities ...","label:a":"(a) Energy profile of each window",
  "fig:a":"figures/profile.png","caption":"..."}}}}
```

**A template is a catalog entry.** It has a zod props schema and a set of slots. Each slot has a box `[x, y, w, h]` in pt on a 960 x 540 canvas. Each text slot also has a role (`title`, `subtitle`, `label`, `caption` or `note`) and a `lines` limit.

The role fixes the font, size, line height and colour. These are defined once in the pack theme (`templates/<pack>/pack.json`) and are never shrunk. `catalog.prompt()` generates the agent instructions from the catalog.

This mirrors slidekit's `kinds/*.py` + `standards.py`, with one standard defined once and named profiles for exceptions. It also mirrors json-render's `defineSchema` / `defineCatalog` / `defineRegistry`, the `define*`/`create*` naming, and nullable rather than optional props.

**Portable templates.** This is a user requirement. Templates are data, not code tied to one deck or one project.

- **Three separate layers.**
  - A *theme* holds the canvas size, fonts, text roles, colours, background variants and logo assets.
  - A *layout* is a slot geometry expressed against the theme's canvas.
  - A *slide* holds the content only.
- **Self-contained template pack.** A theme and its layouts ship as one folder, `templates/<pack>/`. It contains `pack.json` (theme and layouts as JSON, validated by a published JSON Schema), its font files and its images. Copy the folder to another machine or repo and it works. Nothing in it points at an absolute path or at Fornax.
- **Slides reference their pack.** A deck names its pack and version in `deck.json`, for example `"template": "nus-icl@2"`. Swapping the pack re-themes the deck, as long as the slot names match. A layout may declare aliases so slots from another pack can be mapped.
- **Generic names in core.** Core and the catalog contain no project vocabulary: no CO2, no ALF, no formate. Slot roles are generic: `title`, `subtitle`, `body`, `label`, `caption`, `figure`, `note`. The ALF look is just the first pack, `nus-icl`, and the user's rules (passive voice, 65-character subtitle) live in that pack's optional `rules` block, not in folio.
- **The catalog is built from packs at load time.** zod schemas and `catalog.prompt()` are generated from whatever packs are installed, so a new pack needs no code.
- **Export and import of packs.** `folio pack export <deck>` writes the pack a deck uses. `folio pack import <folder|url>` installs one. The later pptx importer from step 8 outputs a pack, never deck-specific code.
- **Units.** Packs use pt on a declared canvas, so a 16:9 pack at 960 x 540 and an A4 pack can coexist.

**Overflow is measured in the rendered DOM, by one routine used in three places.** The browser renderer counts the laid-out lines of each text slot with `Range.getClientRects` and compares them with `lines`. Three things use it:
- The live view draws an outline and a counter such as "5/4 lines".
- `folio check <deck>` drives the same page headless and prints JSON warnings. It exits 0.
- `folio pdf` prints the same warnings.

The pure core function `overflowWarnings(measured, limits)` turns the measurements into warnings. Using one font (Liberation Sans as a webfont) and one renderer means the preview on the PC and the headless run on Fornax break lines identically.

**The server runs on Fornax and binds to `127.0.0.1:4310`.** The user reaches it in one of two ways:
- `ssh -L 4310:localhost:4310 fornax`, then open `http://localhost:4310`.
- VS Code Remote-SSH, which forwards the port by itself.

The server's job:
- A file watcher (chokidar) pushes changes over Server-Sent Events, so an edit from any worker appears in the browser in about 100 ms. On Windows and macOS the watcher is one recursive `fs.watch` per tree instead, compared with the disk every second (`packages/server/src/treewatch.ts`, same events). On macOS chokidar's watch per new folder made libuv replace its one FSEvents stream and lose changes made beside it (`spec/live/streams.md`). On Windows chokidar holds a handle on every watched subfolder there, and Windows then refuses to rename or remove the folder above it, so a deck folder could not be renamed while the server ran.
- `PATCH /api/slides/:id` takes an RFC 6902 patch with `If-Match: <rev>`. A stale revision returns 409 and nothing is lost.
- Writes are atomic: a temporary file, then a rename.
- Every write is appended to `decks/<deck>/.folio/log/YYYY-MM-DD.jsonl` with the worker name.
- The Origin check must accept forwarded `localhost`. open-slide's request guard rejects proxied saves, so avoid that pattern.

**Workers use the CLI, not the browser:**
- `folio new <deck> --template note-figure --worker w1` allocates the next id under a lock.
- `folio patch <deck>/<id> patch.json` applies a patch with the revision check.
- `folio check <deck>` returns warnings as JSON.
- `folio pdf <deck>` writes the PDF.

**PDF.** Playwright Chromium headless, `page.pdf({width:'960pt', height:'540pt'})`, using the same renderer and font.

**Repo layout.** `~/folio` is a pnpm workspace, MIT licence; confirm the licence with the user.

| Path | Job |
|---|---|
| `packages/core/src/schema.ts` | Slide schema via json-render `defineSchema` |
| `packages/core/src/theme.ts` | Theme types and text-role resolution; no built-in canvas or fonts, those come from the pack |
| `packages/core/src/pack.ts` | Pack JSON Schema and loader (pure: takes parsed JSON, returns theme + layouts) |
| `packages/core/src/catalog.ts` | `defineCatalog`, `prompt()` |
| `packages/core/src/overflow.ts` | `overflowWarnings(measured, limits)` (pure) |
| `packages/web/` | Vite + React registry, canvas, DOM line measurer, editable slots, SSE client |
| `packages/server/` | HTTP server, watcher, SSE, PATCH with revision, atomic write, log |
| `packages/cli/` | `folio serve / new / patch / check / pdf` |
| `templates/nus-icl/` | First portable pack, version 2: pack.json with 27 layouts from `01_co2-movement.pptx` and its master, Liberation Sans (OFL), Roboto Bold for the wordmark, logos; version 1 in `templates/.archive/nus-icl-v1/` |
| `decks/example/` | One demo slide |

## 4b. Region comments (user requirement)

**What the user does.** In the browser the user:
- drags a rectangle anywhere on a slide, or clicks one slot, and types a message;
- sees each open comment as a numbered pin on the slide, with its thread in a side panel;
- can reply, and can press Resolve.

**Sketch layer in comment mode (added 2026-10-12).** The user's words: "add a quick canvas when user are in comment mode so that they can draw, put rectangles, draw arrows to help commentin". In comment mode a transparent layer over the slide offers three tools: freehand pen, rectangle and arrow, plus undo and clear. The marks are vectors in pt on the pack canvas, stored in the comment as `marks: [{tool: "pen"|"rect"|"arrow", points: [[x, y], ...]}]` in the pack's canvas units, drawn in ink over the slide in the browser, and burnt into both screenshots, so an agent sees them in `shot-region.png` and `shot-slide.png`. If no region was dragged, the region defaults to the bounding box of the marks. The slide itself is never changed by a mark.

**Attachments in messages (added 2026-10-12).** The user's words: "make comments image insertable pls", then "ie, comments are file attachable (upload". Any message, the first one or a reply, may carry files: the user uploads them with an attach button, or pastes or drops them into the composer; a worker passes `folio comment reply <cid> "text" --attach plot.png` (repeatable). Each file is stored beside the screenshots as `comments/<cid>/att-<n>-<safe name>` (at most 25 MB each, any type) and listed on the message as `attachments: [{file, name, type, bytes}]`. Images show as thumbnails that open full size; other files show as a chip with name and size that downloads the file. `folio comments` prints every attachment path so a multimodal agent can open them. Drafts keep their uploads until sent or discarded.

**What gets recorded.** Each comment is one file, `decks/<deck>/comments/<cid>.json`. One file per comment means the user and parallel workers never write the same file.

| Field | Content |
|---|---|
| `id`, `slide`, `slideRev` | Comment id, slide id, and the slide revision it was made on |
| `region` | `[x, y, w, h]` in pt on the pack canvas, so it does not depend on screen resolution |
| `marks` | The sketch-layer pen strokes, rectangles and arrows, as vectors in pt (above) |
| `components` | Every slot whose box intersects the region: slot name, role, the text, figure path or hook inputs at that moment, and its overflow and hook state. Computed by core from the region and the layout boxes. |
| `shots` | `shot-region.png` (the region at 2x) and `shot-slide.png` (the whole slide with the region outlined). Both are rendered server-side by Playwright through the same renderer, so they match the live view, and stored in `comments/<cid>/`. |
| `thread` | A list of `{author, at, text}`. `author` is `user` or a worker name. |
| `status` | `open`, then `answered` once a worker has replied or changed the slide, then `resolved` |

**How the agent sees comments.**
- `folio comments <deck>` lists open comments: id, slide, components, the last message, whose turn it is, and the paths of the two screenshots, so a multimodal agent can open them. Add `--json` for machine-readable output.
- `folio status`, `folio check` and `folio pdf` all print the open-comment table first, with the count in their summary line. A worker therefore sees outstanding comments every time it compiles. Open comments are a warning, never a failure.
- A worker replies with `folio comment reply <cid> "text"`. If the slide revision has moved since the comment, the reply records the new revision and attaches fresh screenshots, so the user sees the before and the after.

**Resolution and archive.**
- Only the user resolves, by pressing Resolve in the browser. A worker may set `answered` ("I think this is done") but never `resolved`, so the user stays the judge. This is a proposed default; confirm it with the user.
- A resolved comment moves to `comments/.archive/YYYY-MM-DD/<cid>/` with its screenshots and full thread. Nothing is deleted.
- The browser has an "archived" filter.

**Live.**
- New comments and replies reach every open browser over the same SSE channel as slide edits.
- Two pure core functions support this: `intersectingSlots(region, layout)` and `commentTurn(thread)`.

**Survey note (weak evidence, docs only).** open-slide's `/apply-comments` stores comments as base64 markers inside the JSX source, with no region, no screenshot and no thread. json-render has no comments.

## 4c. Editor UI style: cavitas theme and impeccable

**impeccable is installed in `~/folio`.** It was set up the same way as in cavitas: `.agents/skills/impeccable/` was copied from `~/cavitas`, `.claude/skills/impeccable` is a symlink to it, and `skills-lock.json` pins source `pbakaus/impeccable` and hash `d4cfdc3b...b490`. Load it before any layout or UI design work; `deliverables/CLAUDE.md` requires this.

**research-plot-style is installed at `.claude/skills/research-plot-style/SKILL.md`** (copied from the Research repo). It is the house style for every figure a hook draws: warm near-black ink `#1F1E1C`, one orange accent `#F5572F`, warm greys, bold left-aligned panel titles, a shared bottom legend, no subtitle and no grey text. Load it before writing any hook or default plot.

**The cavitas theme is in `~/folio/theme/cavitas/`.** It was copied from cavitas commit `4441279`, recorded in `SOURCE_COMMIT`.

| File | What it is |
|---|---|
| `DESIGN.md`, `design.md` | The style reference. Its principles: "a laboratory instrument, not a dashboard"; an achromatic adaptive palette; hairlines, not shadows; pill controls; a 24 px pane radius and a 6 px card radius; monospace tabular numbers; one frosted-glass pane over the scene. |
| `styles.css` | cavitas's single source of truth, `web/src/styles.css` (1899 lines) |
| `tokens.json`, `variables.css`, `theme.css` | Exported tokens |

**How folio applies the theme.**
- Only the editor chrome uses these tokens: sidebar, toolbar, comment panel and warning list. In cavitas the 3D scene is the display type; in folio the slide is, and the glass pane floats over the deck.
- Danger red is spent on one thing only: a warning (overflow or a failed hook). Comment pins use ink.
- Slide content never takes cavitas tokens; it takes the deck pack.
- cavitas lists `OpenAI Sans` first. Do not bundle it unless its licence allows; fall back to system UI fonts.
- Build the chrome with Shadcn components restyled by these tokens, per the user's frontend rule.

## 4d. Plot hooks: templates that draw their own figures (user requirement)

**The idea.** A figure slot in a layout can name a *hook*: a script the template runs to draw the picture. The agent supplies only what to plot, never plotting code or styling. This is slidekit's kind idea (`[[job]]` + `standards.py` + `draw.py`, see `reference/slidekit/`) made generic and portable.

**Declared in the pack.** A hook lives in `templates/<pack>/hooks/<name>/` and travels with the pack, so it is portable. It contains:

| Part | Content |
|---|---|
| `hook.json` | `name`, `inputs` (a JSON Schema, which becomes part of the catalog, so `catalog.prompt()` tells agents what to give), `command` (for example `python draw.py`), `outputs` (`png` or `svg`), `timeout`, `runtime` (an environment name the server resolves, never an absolute path) |
| `draw.py`, or any language | Reads one JSON object on stdin: `{inputs, box:{w,h} in pt, dpi, out}`. Writes the figure at exactly the box size, never cropped or rescaled afterwards (the house rule from `conventions.md`). Prints warnings as JSON lines `{"warning": "...", "field": "..."}` on stdout. |

**Used in a slide.** The agent writes the inputs only, for example:
`"fig:a": {"hook": "energy-profile", "inputs": {"runs": ["band1", "band2"], "zero": "ends"}}`

**Run by the server, in parallel, cached.**
- When a slide's hook inputs change, the server validates them against the hook schema. It then runs the hook in a worker pool, many hooks in parallel across slides, with a per-hook timeout.
- Output is cached at `decks/<deck>/.folio/hooks/<key>.png`, where the key is the hash of the inputs, box, hook version and script hash. The same inputs never rerun.
- The new figure is pushed to the browser over SSE. While it runs, the slot shows a "drawing..." state.
- Each run writes a record to `.folio/hooks/log/YYYY-MM-DD.jsonl`: key, inputs, exit code, duration, stderr tail and warnings. This follows the user's rules on reproducibility and on timing each step.

**When things go wrong, it warns and never blocks.** The reported cases are:
- inputs that fail the schema (the bad key is named by its path);
- a non-zero exit, with the stderr tail shown;
- a timeout;
- warnings the script printed;
- an output whose size does not match the box.

In each case the slot shows the last good figure with a red warning badge, or a placeholder if none exists. The case is listed by `folio check`, `folio status` and `folio pdf`, with the same exit-0 policy as overflow. A comment the user leaves on a hooked figure records the hook inputs and the last run record as part of `components`.

**Core / scratch split.**
- Core (pure): `hookCacheKey(inputs, box, version)`, `validateHookInputs`, and `hookWarnings(runRecord)`.
- Scratch: the process runner, the pool, the cache and the log.

**Where it runs.** Hooks run on the machine that serves folio, which is Fornax, so they read run data directly. Hooks that need cluster compute are out of scope for v1. In this project a hook may call a Fornax plotting script, as `draw.py` already does in slidekit.

**Market note.** json-render has no build-time hooks; its `$computed` values are client-side functions. Quarto and Jupyter-based decks run code cells, but inline and unschema'd. Neither gives a schema-checked, cached, warn-only figure slot. This is weak evidence from docs; recheck before building.

## 4e. Hook queue management: one bad update must not break the system (user requirement)

**Core principle: the queue is derived, not stored.**
- The desired state is "every hooked slot has a figure for its current inputs". The server reconciles toward that state, in the same way a Kubernetes controller does.
- On every slide change, and once at startup, it computes the cache keys of all hooked slots and enqueues only the missing ones.
- Because the cache key is the hash of inputs, box, hook version and script hash, a job is idempotent.
- A server restart therefore loses nothing: the queue is rebuilt from the slides.
- No Redis and no database are needed. This is this project's own design, built on the reconciliation pattern.

**Isolation rules.**

| Risk | Guard |
|---|---|
| A hook crashes or hangs | Each run is its own child process in its own process group, in a temporary working directory. On timeout the whole group is killed. The server process never runs hook code. |
| A half-written figure | Output is written to a temporary file, checked (exists, decodes, has the box size), then renamed into the cache. The slot keeps showing the last good figure until then. |
| Rapid edits flood the queue | Debounce of about 300 ms per slot, then latest-wins: a newer input for the same slot cancels the queued job, or kills the running one for that slot. |
| One hook starves the others | A global concurrency cap (default 4, configurable) plus a per-hook cap (default 2). Jobs are fair-queued round-robin across hooks and across workers' slides. |
| A broken hook keeps failing | Circuit breaker: after 3 consecutive failures of one hook version, that hook is **paused**. Its slots show the last good figure with a "hook paused" warning. Every other hook keeps running. `folio queue resume <hook>` re-arms it. |
| A hook script or pack update invalidates every cache entry (a rerun storm) | Canary rollout. The new version first runs on one slot. If it succeeds, the rest roll out, rate-limited, with slides open in a browser first. If it fails, the rollout stops: old figures stay, with a "stale: new hook version failed" warning. Old outputs are never removed until the new one exists. |
| Too much load on the shared login node | The global cap, `nice` on child processes, and an optional memory limit per run (`prlimit --as`). Hooks needing real compute are out of scope for v1, and are never sent to PBS without the user's approval. |
| A transient failure | At most 1 automatic retry, and only for timeout or signal kill, never for a schema error or a normal non-zero exit. |

**Priority order.**
1. The slot the user is looking at.
2. Slides open in any browser.
3. Slides a worker is editing.
4. Everything else.

**Visibility.**
- `folio queue` shows running, queued, failed and paused jobs, each with hook, slide, slot, age and the last error.
- `folio queue --json` gives the same for agents.
- The browser has a small queue indicator, styled like the rest of the chrome (cavitas tokens).
- Every state change goes into the hook log (`.folio/hooks/log/YYYY-MM-DD.jsonl`).
- Paused hooks and stale figures appear as warnings in `folio check`, `status` and `pdf`, under the warning model in `WARNINGS.md`.
- `folio pdf` waits for queued jobs of the deck up to a timeout. It then exports with the last good figures and lists what was stale.

**Libraries (check licence and release before use).**
- `p-queue` (MIT, sindresorhus) for the in-process concurrency, priority and per-key caps.
- `execa` (MIT) for child processes with timeout and process-group kill.
- BullMQ is rejected because it needs Redis, which is an extra service on a shared login node.
- piscina is rejected because it uses worker threads, which share the server process, so a crash would not be isolated.

**Core / scratch split.**
- Core (pure): `desiredJobs(slides, packs, cacheIndex)`, `nextJobs(queue, caps, priorities)`, `breakerState(history)` and `rolloutStep(state, result)`.
- Scratch: processes, files, timers.

## 4f. Comment inbox: one place for the user to manage every comment (user requirement)

**One inbox page, at `/inbox` in the same server.** It lists every comment across every deck the server holds, not just one slide's pins. Comments stay one file each (section 4b), so parallel writers are still safe. The inbox reads a derived index that the watcher keeps current; there is no central database to corrupt.

| Feature | Behaviour |
|---|---|
| Views | Needs me (agent replied, user's turn), Waiting on agent, Answered (agent says done, awaiting Resolve), Resolved/archived |
| Filters and search | By deck, slide, slot role, author (user or worker name), age, status, and full-text search over messages |
| Each row | Region thumbnail, deck/slide, components, the last message, whose turn it is, an unread dot, and age |
| Open a row | Jumps to the slide with the region highlighted and the thread open. The before/after screenshots sit side by side when the slide has changed since the comment. |
| Bulk actions | Resolve, reopen, or reassign to a worker for many comments at once |
| Unread state | Per user, kept in `.folio/inbox/<user>.json`, so new agent replies show a dot and a count in the header of every folio page |
| Stale comments | A comment whose slot no longer exists, or whose slide was archived, is flagged "orphaned" rather than lost |

**Open a comment where it was made (added 2026-10-12).** The user's words: "in comment manager, when user clicks a comment, auto go to that page with the draft the user made, e.g. the drawing. design the whole thing pls". The design:

- **One address per comment.** Every comment has a link `/<deck8>/?slide=<id>&comment=<cid>`. The inbox row, a link pasted in chat, and `folio comments` all print this link, so one click from anywhere lands in the same state.
- **What the editor does on arrival.**
  1. It opens the slide in the main canvas and scrolls the rail to it.
  2. It switches to Edit (comment mode until 2026-10-12, when the user said "merge comment and edit to edit") and draws the comment's region outline and its `marks` (pen, rectangles, arrows) over the slide, exactly as they were drawn, in pt, so they line up at any zoom.
  3. It opens the thread in the side panel, scrolled to the first unread message, and marks the comment read.
  4. Every other comment on that slide shows as a dimmed pin, so the focus is on the one clicked.
- **Before and after.** When `slideRev` is older than the slide's current rev, the canvas has a two-state toggle, "then" and "now". "then" shows `shot-slide.png` from when the comment was made; "now" shows the live slide. Each later reply that carried fresh screenshots adds a step to the toggle, so the user can step through how the slide changed in answer to the comment. The marks stay drawn in both states.
- **Drafts are never lost.** A comment being written (text, region and marks not yet sent) is a draft, saved about 1 s after each change to `.folio/drafts/<user>/<draftid>.json`, not to `comments/`, so agents never see it. The inbox has a "Drafts" view; clicking a draft opens its slide in comment mode with the half-drawn marks and the unsent text restored, ready to continue. Send moves it to `comments/<cid>.json`; Discard moves it to `.folio/drafts/.archive/`. A draft whose slide has changed shows the same "then/now" toggle.
- **Inbox to editor and back.** The inbox and the editor are two views of the same page shell. Opening a comment keeps the inbox list as a collapsible left column (at narrow widths, a back button), with Previous and Next to walk the filtered list without returning to it. The filter state lives in the URL, so Back restores the list as it was.
- **Orphans.** If the comment's slot no longer exists, the region and marks are still drawn at their pt position and the panel says which slot was removed. If the slide was archived, the slide is opened read-only from `.archive/` with a note.
- **Core (pure):** `commentLink(deckToken, slide, cid)`, `parseCommentLink(url)`, `marksBounds(marks)` (the default region), `revisionSteps(comment)` (the then/now steps).

**The inbox is a task board (added 2026-10-12).** Comments are tasks for the agents, so `/inbox` shows them as columns, left to right:

| Column | What is in it | How a card gets there |
|---|---|---|
| Queue | Open comments whose turn is the agent's and that no worker has claimed, in priority order | New comments; a user reply; dragging from Held or Done |
| In progress | Claimed by a worker (`assignee` set), agent's turn | `folio comment next` or `folio comment assign` |
| Review | The agent replied or marked it answered; the user's turn | A worker's reply or `--answered` |
| Held | Parked by the user; agents must not work on it, and it raises no FOLIO-CMT-001 | Dragging there |
| Done | Resolved and archived | Dragging there, or Resolve |

- Dragging a card within Queue sets its priority. The order is stored as a `rank` number on each comment (the moved card takes the midpoint of its new neighbours), so a move rewrites only the moved comment's file and parallel writers stay safe.
- Dragging between columns changes status: to Held sets `held`, to Queue sets `open` and clears the assignee, to Done resolves (user only), out of Done reopens. In progress is entered only by a worker claiming a card. Every move also has keyboard and button equivalents on the card.
- `folio comments` and `folio inbox` list the queue in rank order; `folio comment next --worker W` claims the top Queue card and prints it, so parallel workers take different cards.
- Drafts are a separate toggle on the board, not a column; they are the user's own.

**Every comment is a tiny chat, and can be followed (added 2026-10-12).**
- Clicking a card on the board opens the comment as a chat panel beside the board: messages as bubbles (the user's on the right, agents' on the left, each with author and time), attachments and screenshots inline, a composer with attach, paste and drop at the foot, and a link to open it on its slide. New messages appear live. The editor's Comments tab draws threads with the same chat view.
- A comment stores `followers: string[]`. The user follows every comment they create; a worker follows a comment it claims or replies to. Anyone can follow or unfollow with the bell on the chat panel or `folio comment follow|unfollow <cid> --worker W`.
- Unread counts and the optional browser notification come only from followed comments. The board has a "Following" filter.
- An agent can listen: `folio comment watch <cid> --worker W` prints each new message as one JSON line as it arrives; `--until-reply` exits after the first message from someone else, so an agent can ask the user a question and wait. `folio comment watch --following --worker W` listens to every comment the worker follows.

**Agent and CLI side.**
- `folio inbox [--deck D] [--status open] [--json]` gives the same list across decks.
- `folio status` shows the per-deck counts.
- A worker can be assigned a comment (`assignee` field), so parallel workers do not both answer it.
- Counts follow the warning model in `WARNINGS.md`: code `FOLIO-CMT-001`, kind `open`.
- "Clear all" per column (2026-10-12, spec/comments/board.md) is one `POST /api/inbox/clear {column, cards}` run synchronously by the server. Clearing Done adds `clearedAt` to each resolved comment instead of a further archive level: the file stays where resolving put it, `inboxIndex` skips a resolved comment with `clearedAt` (core `onBoard`), search still reads it, and reopening drops the field.

**Workspace.**
- The server serves a workspace: one root folder holding many decks and their packs, `folio serve <workspace>`.
- The inbox covers the whole workspace.

**Core / scratch split.**
- Core (pure): `inboxIndex(comments, readState)`, `filterInbox(index, query)`, `turnOf(thread)`.
- Scratch: file scan, watcher, HTTP.

## 4g. Python inside a TypeScript package (user requirement)

**The server, CLI and browser are TypeScript, but Python is a first-class citizen.** It enters in three places.

**1. Python hooks (the main use).** A hook's `command` may be any executable. Python is supported directly:
- **Named runtimes, never paths in a pack.** A pack's `hook.json` says `"runtime": "python"`. The workspace config `folio.toml` maps that name to an interpreter, so packs stay portable. On Fornax this is the project's single environment, for example `python = "/home/li.fuzhi/venv312-gpu/bin/python"`, written in a machine-local, git-ignored `folio.local.toml`. Two more rules:
  - A missing runtime is a warning: `FOLIO-HOOK-006`, "runtime not configured", naming what to set.
  - A hook may declare `requires = ["matplotlib>=3.8"]`. folio checks the requirement once with `python -c "import ..."` and warns if it is not met. folio never installs anything itself.
- **The `folio-hook` Python helper.** This is a small pure-Python package (`python/folio_hook/`, MIT, installable with pip from the repo). It provides:
  - `request = read_request()`, which gives the inputs, the box size in pt, dpi and the output path;
  - `warn(message, field=None)`;
  - `save_figure(fig)`, which writes a matplotlib figure at exactly the box size and dpi;
  - `fail(message)`.

  The helper hides the stdin/stdout JSON contract, so a hook author writes only plotting code. Its core is pure (the request parse and the size maths); file and matplotlib handling is scratch.
- **A warm Python pool, optional and per hook.** Importing matplotlib or ase costs time in every new process (measure it in the spike). A hook can set `"mode": "warm"`. folio then keeps a few long-lived Python worker processes that import once and run the hook function repeatedly. The queue guards in section 4e still apply:
  - one job per worker at a time;
  - kill and respawn on timeout or crash;
  - recycle after N jobs (default 50) to stop leaks;
  - the circuit breaker works per hook.

  The default is `"mode": "spawn"`, a fresh process each run, which is the safest. Use `warm` only for hooks whose import time dominates.

**2. A Python client for driving folio.** `python/folio_client/` is a thin wrapper over the server's HTTP API, the same API the CLI uses:
- `Deck.open(...)`, `deck.new_slide(...)`, `slide.patch(...)`;
- `comments(...)`, `reply(...)`;
- `check()`.

Python-based workers and notebooks can therefore build decks without the Node CLI. Revision checks (409) surface as a Python exception.

**3. Calling Python from the CLI.** `folio run-hook <deck>/<slide>/<slot>` runs one hook in the foreground with its full output, for debugging a Python plot script.

**Libraries.** `execa` (MIT) is already chosen for processes. No Python-in-Node bridge is needed: pythonia and node-calls-python are rejected because they couple the two runtimes in one process, which breaks the isolation rule in section 4e.

## 4h. Many decks at once: one port, one name per deck, cheap streams (user requirement)

**What cavitas does.** This was read from `~/cavitas/cavitas/viewer/session.py` and `present.py` at commit `4441279`.
- **One port per process.** `LinkHub` binds once. Every scene is mounted under a short hex name, `/<token>/`, so any number of scenes share one SSH forward.
- **A fixed port band.** `DEFAULT_LINK_PORT = 8766`, band of 4. A fixed number lets `~/.ssh/config` forward it once, for good. An ephemeral port could never be reached, because the forward would change every restart.
- **The token.** `session_token()` gives `TOKEN_DIGITS = 10` hex digits, the blake2s of time and a counter. It is a name, not a password: loopback only, and a collision is refused outright. When serving off loopback, `present.serve` mounts the whole page behind `secrets.token_urlsafe(24)` instead.
- **Routes per token.**
  - `GET /` lists every scene, the landing page when the token is forgotten.
  - `GET /<token>/` is the app.
  - `GET /<token>/events` is an SSE stream.
  - `POST /<token>/publish` fans out to every other peer.
  - `GET /` and the rest are plain stdlib HTTP.
- **The browser never learns the token.** Every address is resolved relative to a `base` written into the page bootstrap (`linked_page`). Writing the base, rather than deriving it from the URL, avoids the trailing-slash bug: `/<token>` without a slash would post to the hub. The bootstrap also carries the current state, so the first frame is already right instead of snapping later.
- **Stream hygiene.**
  - `HEARTBEAT = 15 s`, under proxy and forward idle limits.
  - Per-peer `BACKLOG = 64`, dropping the oldest.
  - `coalesce()` keeps only the last of the "readings" that a later one replaces (`LAST_WINS`, for example camera), and keeps every event in order.

**What folio takes, and where it differs.**

| Topic | folio |
|---|---|
| Deck name in the URL | `/<deck8>/`: 8 lowercase hex digits, per the user. Unlike cavitas, the name is **stable across restarts**. It is the blake2s of a random id created once and stored in `deck.json` (`"token"`), so a bookmark or a link in a comment keeps working. A collision between two decks is refused at mount, naming both. A renamed or moved deck keeps its token. |
| Port | One server per workspace on a fixed band, `4310` then up to 3 above. Forward it once in `~/.ssh/config`, or let VS Code Remote-SSH forward it. |
| Routes | `GET /` lists every deck (title, slide count, open comments, warnings) plus the inbox. `GET /<deck8>/` is the editor. `GET /<deck8>/events` is SSE. `GET /<deck8>/manifest` returns every slide's id, rev and title. `GET /<deck8>/slides/<id>` fetches one slide. `PATCH /<deck8>/slides/<id>` edits one. `/inbox` and `/inbox/events` cover the whole workspace. |
| Base | Written into the page bootstrap, and every client URL is relative to it (the cavitas lesson). |
| Off loopback | Only on request. The whole app is then mounted behind `secrets`-grade random path. The deck token is a name, never a password. |

**Optimising many decks open at once.**
1. **One connection per browser, not per tab.** Browsers allow only 6 HTTP/1.1 connections per origin, and SSH-forwarded plain HTTP cannot use HTTP/2. So the seventh tab with its own SSE stream would hang. folio therefore opens one `EventSource` per browser inside a `SharedWorker`, at `/events?decks=a1b2c3d4,e5f6a7b8`. Tabs subscribe and unsubscribe to deck tokens through the worker, and the server multiplexes events tagged with the deck token. Where `SharedWorker` is missing, one tab holds the stream and relays to the others through `BroadcastChannel`, with leader election by Web Locks. Per-tab SSE is the last fallback.
2. **Small events.** An edit event is `{deck, slide, rev, patch}`, not the whole slide. A client whose base rev does not match fetches that one slide. Figures travel as URLs keyed by content hash with `Cache-Control: immutable`, so reopening a deck re-downloads no images.
3. **Events against readings, as in cavitas.**
   - Events are never dropped or coalesced: edits, comments, warnings and hook results.
   - Readings are coalesced last-wins: presence (who is viewing which slide), queue progress and hook "drawing..." states.
   - Each subscriber has a bounded backlog (64). If the backlog overflows on events, the server sends one `resync` marker instead of dropping, and the client refetches the manifest and only the slides whose rev changed.
4. **Resume without reloading.** Every event carries an SSE `id`, a per-deck sequence number. The server keeps a ring buffer per deck (default 512 events). A reconnect sends `Last-Event-ID` and gets only what it missed. If it fell off the ring, it gets `resync`. Heartbeat every 15 s.
5. **Lazy per-deck work.**
   - The server holds only each deck's manifest in memory.
   - A deck's file watcher starts with its first subscriber and stops after it has been idle for a set time.
   - Overflow measurement and screenshots run only for slides someone is viewing, or when `check`/`pdf` asks.
   - The hook queue priorities from section 4e follow what is open across all decks.
6. **Fast first paint.**
   - `GET /<deck8>/` inlines the manifest and the first visible slides into the bootstrap, as cavitas does with state.
   - The thumbnail rail loads lazily as it scrolls into view.
   - Thumbnails are cached by `(slide, rev)`.
7. **Cross-deck consistency.** A pack shared by two decks is watched once. A pack change emits one event per affected deck, and each deck's view re-renders and re-measures only the slides using the changed layout.

**Core / scratch split.**
- Core (pure): `deckToken(id)`, `isToken`, `coalesce(messages)` with the event/reading split, `replayFrom(ring, lastId)` and `affectedSlides(packChange, decks)`.
- Scratch: HTTP, SSE, the SharedWorker, watchers.

**Verification for this section.**
- Open 10 decks in 10 tabs through one `ssh -L`. All tabs stay live, and the browser's network panel shows one event stream.
- Kill the SSH forward for 30 s and restore it. Every tab resumes from `Last-Event-ID` with no full reload, and edits made meanwhile appear.
- Restart the server. Each deck keeps its `/<deck8>/` address.
- Flood one deck with 1000 queue-progress readings. Other decks' edit events are not delayed, and no edit event is lost.

## 5. Measured facts and the first template

**Fornax (2026-10-12):**
- `node` v20.20.2 at `/usr/bin/node`.
- `pnpm` at `~/.local/bin/pnpm`.
- No Chromium or Chrome on PATH, but Playwright browsers are already in `~/.cache/ms-playwright` (chromium-1243 and chromium_headless_shell-1243). cavitas's `web/scripts/drive.mjs` launches them on the login node with `chromium.launch({args:['--use-gl=angle','--enable-unsafe-swiftshader']})`, so headless PDF and screenshots are expected to work. The spike confirms it.
- `fc-list` finds no Arial.
- No sudo.

**Deck `01_co2-movement.pptx`.** Its full geometry dump is in `reference/alf-01-geometry.txt`:
- 960 x 540 pt, 51 slides.
- Theme font Arial.
- Master `titleStyle` is 26 pt and `bodyStyle` 20 pt.
- Labels, captions and notes are 14 pt.
- Layouts come in plain, Smoke, Khaki and Black variants. A background changes by changing the layout, never by a manual fill.

**First template, `note-figure`, copied by hand from slide 2 (ABSTRACT, layout Title Only).** This is a taste only, not an import.

| Slot | Box [x, y, w, h] pt | Role |
|---|---|---|
| `title` | 25.7, 19.8, 908.7, 29.8 | title 26 pt, upper case |
| `subtitle` | 25.7, 48.8, 908.7, 29.3 | subtitle, one line, at most 65 characters |
| `note` | 25.7, 109.8, 439.6, 400.0 | note 14 pt, justified |
| `label:a` | 494.8, 109.8, 439.6, 23.0 | label 14 pt, one line |
| `fig:a` | 494.8, 132.8, 439.6, 360.2 | picture |
| `caption` | 25.7, 508.0, 908.7, 24.0 | caption 14 pt, one line |

**Other recurring geometry in that deck:**
- A row of three pictures: labels at y 159.0, pictures 290.9 x 239.0 at x 25.7, 334.6 and 643.5.
- A key picture `fig:k` at [810.0, 44.0, 124.4, 38.0].
- The content region is x 25.7 to 934.4.

## 6. Can the user edit while viewing, and how much freedom do they have?

**Yes. The browser view is also the editor.** The proposed scope is below. Confirm it with the user before building it.

| Action | In v1? | How |
|---|---|---|
| Edit the text of any text slot (title, subtitle, label, caption, note) | yes | Click and type (`contenteditable`). The line counter updates on each keystroke. One JSON Patch is sent on blur or Ctrl+S, so a save is one small JSON write. |
| Exceed a slot's line limit | allowed, warned | Red outline and an "N/M lines" counter. The font size never changes. A slot marked `enforce: true` refuses input past its limit; the default is warn-only. |
| Select a region and comment on it; reply in a thread with the agent | yes | Section 4b. |
| Reorder, duplicate or archive slides | yes | Deck sidebar. Archive moves the slide to `.archive/`; nothing is deleted. |
| Swap a picture for another file already in the deck folder | yes | Picker on a `fig:*` slot. |
| Switch a slide's background variant (plain, Smoke, Khaki, Black) | yes | A prop, as in the theme's layout variants. |
| Move or resize a box, or change a font or size | no | Geometry belongs to the template, as in slidekit's single-standard rule. To change it, edit the template, which changes every slide using it. A per-slide override would recreate the "many standards" problem the user rejected on 2026-10-09. |
| Rich formatting inside text (bold, sub/superscript such as CO₂, Å) | sub/superscript and bold only | Stored as a minimal inline markup in the slot string. |

**Concurrency while the user edits.**
- If a worker changes the same slide while the user is typing, the save returns 409.
- The browser then shows both versions and lets the user keep theirs or reload.
- Edits on other slides arrive live without interrupting typing.

## 7. Order of work

1. **Spike the two risks first.**
   - (a) Install Playwright Chromium into `~/.cache/ms-playwright` on the Fornax login node with no sudo, and print a test PDF. If system libraries are missing, fall back to printing PDFs from the PC's browser.
   - (b) Check whether Liberation Sans breaks lines like PowerPoint. Take three captions and the slide-2 note from `reference/alf-01-geometry.txt` and compare their line counts in the browser against the deck.
2. Repo skeleton (pnpm workspace) plus core pack schema and loader, and the first pack `templates/nus-icl` with the `note-figure` layout.
3. Renderer and server with SSE live reload, mounted at `/<deck8>/` from the start (section 4h: stable token, fixed port band, base in bootstrap, multiplexed events). Check through `ssh -L` from the PC. Add the SharedWorker multiplexing and resume once two decks work.
4. Overflow measurement, the live outline and `folio check`.
5. In-place editing with revision-checked patches, in the scope the user confirms from section 6.
6. Multi-worker CLI (`new`, `patch`) and the per-date log.
7. Python support first (section 4g: runtimes in `folio.toml`, the `folio_hook` helper, spawn mode), then plot hooks (section 4d) with queue management (section 4e): hook.json schema, derived queue, isolation guards, circuit breaker, canary rollout, `folio queue`, cache, warnings. The first hook is a simple line plot in the house plot style (skill `research-plot-style`).
8. Region comments (section 4b), then the inbox (section 4f): region select, server screenshots, comment files, threads, `folio comments`, the comment table in `status`/`check`/`pdf`, and Resolve with archive.
9. `folio pdf`.
10. **A pptx importer, with merge, edit, export and a guide (done 2026-10-13).** The user asked for it: "Add either help or tool so thag future agent can easily convert other ppt to templates and eg merge edit or export template" (2026-10-13). (Reading the deck by hand for `nus-icl` v2, 27 layouts, had been allowed earlier the same day.) `folio pack import <file.pptx> --name <pack> [--from-slides]` reads the master, its layouts and, with `--from-slides`, the slides' own structures into a draft pack and an `import-report.md`; `folio pack merge`, `folio pack edit` and `folio pack export [--zip] [--pptx]` do the rest; `folio pack guide` prints `docs/pack-guide.md`. Spec: `spec/slides/pack-tools.md`.

## 8. Verification

- **Core tests.** `pnpm test`: core unit tests for `overflowWarnings`, and a golden test of `catalog.prompt()`.
- **Live view.**
  - Start `folio serve decks/example` on Fornax and open `http://localhost:4310` on the PC through `ssh -L`.
  - Edit the slide JSON on Fornax. The browser updates with no reload.
  - Type into `note` past its limit. An outline appears and the font size is unchanged.
- **Two workers.**
  - Two shells run `folio new` and `folio patch` on different slides at once. Both changes appear and neither is lost.
  - A stale `If-Match` returns 409.
- **Check.** `folio check decks/example` exits 0 and lists the same warnings the browser shows.
- **Hooks.**
  - Put valid inputs in a hooked slot. The figure appears in the browser.
  - Repeat the same inputs. The cache is hit, with no rerun.
  - Give a bad key. A warning names its path.
  - A script that exits 1 leaves the last good figure with a badge, and `folio check` exits 0 and lists the failure.
- **Queue.**
  - Edit one slot's inputs 10 times quickly: only the last one runs.
  - A hook that hangs is killed at its timeout, and the others finish.
  - Three failures in a row pause the hook, and other hooks keep running.
  - Change a hook's script: one canary run happens first. Break the script: the rollout stops and the old figures stay.
  - Kill the server mid-run and restart it: the queue rebuilds and nothing is half-written.
- **Python.**
  - A matplotlib hook using `folio_hook.save_figure` writes a PNG of exactly the box size.
  - Unset the `python` runtime: `FOLIO-HOOK-006` appears.
  - Time a `warm` hook against `spawn` over 20 runs and record both times; warm should be faster after the first run, and survives a deliberate crash by respawning.
  - `folio_client` creates a slide and gets a 409 on a stale revision.
- **Inbox.** Comments from two decks appear in `/inbox`. An agent reply sets the unread dot. Bulk resolve archives both. `folio inbox --json` matches the page.
- **Comments.**
  - Drag a region over the note and the figure, then type a message.
  - The comment file lists both slots, and both PNGs exist.
  - `folio status` prints the comment first.
  - `folio comment reply` appears in the browser live.
  - Resolve moves the comment to `comments/.archive/<date>/`.
- **UI style.** Run the impeccable audit on the chrome, and compare it side by side with the cavitas panel.
- **PDF.** `folio pdf decks/example` writes a 960 x 540 pt PDF whose line breaks match the live view.

## 9. What is in `reference/` (plus `theme/cavitas/` and `.agents/skills/impeccable/`, see 4c)

| Path | What it is |
|---|---|
| `pptx/01_co2-movement.pptx` | The deck the user wants to "taste". `nus-icl` v2 was read from it by hand (2026-10-13, with the user's go-ahead); `folio pack import` reproduces v2's master layouts exactly and proposes its 11 house kinds from the slides. |
| `pptx/template_nus.pptx` | The house template: ICL theme, NUS and Deng logos. |
| `alf-01-geometry.txt`, `alf-01-theme.txt` | Every slide's boxes (pt), font sizes and text; the theme fonts and colours. |
| `pptx_geometry_dump.py`, `pptx_theme_dump.py` | The python-pptx scripts that wrote those dumps. |
| `slidekit/kinds/standards.py` | The single home of layout standards (`PROFILES["standard"]`). This is the model for a pack theme. |
| `slidekit/kinds/note_figure.py`, `trend.py`, `profile_pictures.py` | The three main kinds: schema, defaults, expansion. |
| `slidekit/catalog.py`, `spec.py`, `grid.py`, `text.py` | Catalog registration, the TOML spec format, grid layout, text writing. |
| `slidekit/check.py` | The current overflow and overlap rules (0.5 pt slack, one line per text box), checked through PowerPoint COM. |
| `slidekit/text_rules.py` | Banned words and subtitle rules. |
| `slidekit/pi_brief.py` | Character limits: title 90, subtitle 65, caption 125. |
| `slidekit/capacity.py` | Pillow-based capacity estimate (1.2 x size line pitch). |
| `docs/kind-catalog.md` | Generated table of every kind's parameters and the standard profiles. |
| `docs/catalog-spec.md` | The catalog rule: one standard, named compatibility profiles, kinds are general page structures. |
| `docs/07_cloud-and-json-catalog-evaluation.md` | Earlier evaluation: json-render's catalog idea was kept and the library was rejected for PPTX. That rejection does not apply here, because folio's output is web and PDF. |
| `docs/conventions.md`, `docs/vocabulary.md` | Deck conventions and the user's slide vocabulary. |

## 10. Implementation status (2026-10-12)

Steps 1 to 9 are built and committed; step 10 (the pptx importer, merge, edit, export and the guide) was built on 2026-10-13 when the user asked for it. Every check in section 8 runs from `e2e/run-all.sh` (unit tests, 14 browser and CLI checks, the hook and queue suite with its own workspace).

**Deviations from the design above, and why.**
- Overflow is measured as the laid-out text height divided by the line pitch, not with `Range.getClientRects`. Every text style has a fixed line height and sub- and superscripts take none, so the division is exact, and it also counts blank lines, which rects do not.
- The hook queue's scheduling is folio's own pure `nextJobs` in core rather than `p-queue`: the caps, round-robin fairness, busy-slot rule and priorities had to be one testable function, and p-queue would have added a second scheduler around it.
- The canary gates only re-draws caused by a new hook version (same inputs, older version's figure in the slot). A fresh request on a never-run hook runs normally; otherwise one bad input on a new hook blocked every other slot.
- A hook's temporary working folder under `.folio/hooks/tmp/` is removed after the run. It is folio's own scratch, never user material; everything a run produces is either in the cache or in the hook log.
- Spike 1b compares the browser with headless Chromium and with the PDF only, per the user's answer; PowerPoint was not compared.
- Agents never see the user's drafts: `folio inbox` excludes them.
- 2026-10-13, step 10: the importer is TypeScript (fflate for the zip, fast-xml-parser for the XML), not python-pptx. A pptx is a zip of XML; python-pptx does not resolve placeholder inheritance either, so it would have saved little, and in TypeScript `folio pack import` needs no Python runtime or package, and its pure parts are tested with vitest. `pack.json` is edited in place with jsonc-parser, so CRLF, the indent and `720.0` survive. The version is a compatibility number: additions and value changes keep it; removing or renaming what a slide can name bumps it, and the workspace's decks are re-pinned after being checked.
- 2026-10-13: the pack-wide `defaultBackground` is gone; every layout names its `background` and a slide's own prop overrides it. Tables are a slot role with named styles in the pack's `tables`, and any slot may flow `below` another (`spec/slides/tables.md`). The flow is computed by a pure `flowBoxes` from what the page measures, so the live view and print agree.
- 2026-10-13: "Slide template can allow overwrite thus freeform as long as typescript accept it". A slide's `overrides` prop is `DeepPartial` of the layout's own types, validated by a schema derived from the pack's zod schemas, deep-merged over the layout (arrays replace) and re-checked as the pack would be; every consumer reads the merged layout through core `slideLayout`. "Design mechanism so that slide overwrite can be turned to a new slide template": `folio slide promote` writes the merged layout into the pack as a new layout, or into the slide's own layout after an explicit all-slides confirmation; the pack file is edited in place in its own style and keeps its version (`spec/slides/overrides.md`).
- 2026-10-13: "all plots made, can be traced, and the function is sort of reusable direcly, and auto adjust for, eg, size change". Every cached hook output has a trace record beside it (hook file hashes, inputs, box, dpi, runtime, data-file hashes, output sha256); `folio trace` prints it with a regenerate line, the Slide tab says "Made by", PDFs carry a `/FolioTrace` info entry, and a plain image is the note FOLIO-FIG-002. `folio hook list|show|run` and `folio_hook.call` call a hook without a deck through the same `hookJob` key, caches and runner. A figure flowing `below` is drawn at its measured height, a `deck.json` pin change reconciles, and a figure is shown at the box it was made for, never scaled (`spec/hooks/provenance.md`).
- 2026-10-13: "Try use folio with some freeform plots ... push the limit and interate"; "It must be easy to learn and use for agents". A one-off figure drawn by a script is traced like a `write_table` file: `folio box <deck>/<slide> <slot>` and `folio_hook.slot_size` give the slot's box now (overrides, flowed heights), `folio_hook.save_traced(fig, path, script=__file__, inputs=[...])` saves it at its own size with `<image>.trace.json` beside it; `folio trace` prints the script, inputs and a redraw line, FOLIO-FIG-002 names both fixes, FOLIO-FIG-003 warns when the box changed and FOLIO-FIG-004 notes a trace that no longer describes its image; the agent prompt says how (`spec/hooks/provenance.md`).
- 2026-10-13: "should table be traced as well?", plan approved. A table hook's rows are traced as figures are; a `.table.json` file has its sha256 recorded whenever a page reads it and may carry a `source` block (`folio_hook.write_table`) that folio validates and prints, never guesses; a file edit redraws the slide live and reruns its hook; an inline table of numbers is the note FOLIO-TAB-002. Hook PNGs are exactly round(pt x dpi / 72) pixels, checked exactly.
- 2026-10-13: "Try use folio with some freeform plots ... Test both templates and none template" and "It must be easy to learn and use for agents". An override may add a slot the layout lacks, given in full and validated by the pack's own `slotSchema`, so a freeform page is a `canvas` slide with added slots; `folio slide promote` carries them into a new layout. folio ships one neutral pack, `plain@1`, as a pack folder in `packages/server/packs/`; `folio init-deck` without `--template` copies it into the workspace's `templates/` (never over an existing one) and uses it, so promotion still writes only workspace packs (`spec/slides/overrides.md`, `spec/slides/packs.md`).

**Measured.** PDF MediaBox 960 x 540 pt; the PDF breaks the note on the same words as the live view (18 lines compared). One event stream carries ten tabs over two decks; a CLI edit reaches every tab of its deck in about 40 ms; 1000 readings on one deck leave another deck's edits at 4 to 10 ms. Warm Python hooks draw in 0.031 s after a 0.38 s first run, against 0.435 s per figure in spawn mode. Chrome greys pass 4.5:1 on every surface.

**Side by side with cavitas.** The editor's panel matches the cavitas panel's geometry and material (328 px, 12 px inset, 24 px radius, frosted glass, hairlines, pills, tabs at the foot). One difference is deliberate: cavitas's canvas is white because the structure is the scene; folio's canvas is light grey (`#ebebea`) so the white slide's edge stays visible. Superseded 2026-10-12 at the user's request: the page is almost white (`#fafafa`), the slide keeps its edge by a hairline and the faintest lift, and a Light/Dark/System control themes the chrome (`spec/chrome/style.md`). Also superseded 2026-10-12 ("reduce border radius"): the 24 px radius and the pills give way to one scale, 12 px panes, 10 px menus, 6 px cards and controls, 4 px chips, with no pill controls.

**Feature specs.** `spec/` (added 2026-10-12, at the user's request "like cavitas, create a local spec") records each feature as the user described it, one topic per file, cavitas's format: Demand, Behaviour, Never, Status, Where it lives, Checks. A changed demand is confirmed with the user, written into the spec, then coded.

**Not yet done.** Checks from the user's own PC through `ssh -L`; the headless Chromium on Fornax ran every browser check.

**2026-10-13, deck PowerPoint export.** The user's "implement a pptx export mode, so that download default show a popover asking pdf or pptx" adds `folio pptx` and an editor Download format menu (`spec/slides/pptx-export.md`). The pack OOXML writer moved into `@folio/server` so both pack export and deck export use one implementation. Deck slides link to those layouts; text, tables, shapes and blocks are editable, and figures are pictures. The server uses the print page for hook text, figure pixels and flowed slot boxes, then streams bytes without a workspace file. Slide-specific decoration overrides still use the pack layout's decoration set; a distinct variant is needed to carry them exactly. This sandbox refuses loopback listeners, so browser checks need a run where the isolated server can bind; LibreOffice is not installed here for conversion validation.

**2026-10-13, vocabulary bank.** The user's "learn my language, log them into local vocabulary bank" (2026-10-09) and "Vocabulary bank try one deck per bank with easy import or inherit from other bank with template Vocabulary bank as default", then "U can add a new collapsable at slide tab to show voca bank" and "And better the voca bank is editable by user" (2026-10-13), give each deck a Markdown bank `decks/<deck>/vocabulary.md` over its pack's `templates/<pack>/vocabulary.md`, resolved nearest first with `inherits`/`drop` front matter; `folio vocab show|init|inherit|import|add|edits|export`; the bank in `folio prompt`; FOLIO-VOC-001 for a Never word (a warning only, never a refusal or a rewrite); the user's editor text saves recorded in `.folio/vocab-edits.jsonl`; and an editable, closed-by-default Vocabulary bank section in the Slide tab that writes only the deck's own bank (`spec/slides/vocabulary.md`).

**2026-10-14, the held port and VS Code's tunnel.** The user's "folio should get its pages through VS Code's tunnel by itself, the way cavitas does", after a restart of the 4310 server left VS Code's Ports panel holding a dead forward. `folio serve` is now a port holder that binds the port on `127.0.0.1` and `::1` and passes each request to the app behind it on a private port; `folio restart` starts a new app, points new requests at it and retires the old one, and the listener never closes. Requests, not TCP connections, are passed: with connections, a kept-alive browser connection was closed under a request in flight at the swap (2 of 2,696 dropped). `folio open [deck]` and `serve --open` send VS Code's `openExternal` over its CLI socket, the inherited one first and then every `vscode-ipc-*.sock` in the runtime folder newest first, because the inherited path goes stale (`spec/live/server-and-addresses.md`, `spec/live/vscode-open.md`).

**2026-10-28, shape/slot overlap linter.** A pure-core, warn-only overlap check (`FOLIO-SHP-001`, source `shape`) finds where two boxes on a slide cover each other, and `folio check`/`status` list it through `slideContentWarnings` (`spec/slides/shapes.md`). It reports only pairs where an agent placed at least one box — a slot added via `overrides.slots`, or a layout slot whose `box` the slide overrides — so the shipped packs stay quiet despite their own internal overlaps. Intended overlaps are excluded: text inside its own shape, a slot flowing `below` another, and a `label`/`caption` on the figure it describes. The agent skill and `folio prompt` gained the edit-then-verify loop (`folio shot <deck> --changed --sheet`, then `folio check <deck>` and fix any new overflow or overlap warning).

**2026-10-28, `folio fits <deck>/<id>` (agent-side, read-only).** Auto-fit/reflow was rejected (it would silently move the author's content), so the agent gets the measurement side of that gap instead: `folio fits <deck>/<id>` measures the slide's current content against **every layout in its pack** and lists, per layout, whether it fits with no FOLIO-OVF finding, and if not, the overflowing slot and how far over. It never changes the slide. The fit decision is pure core (`layoutFit`, over the same `slideOverflowWarnings` the checker uses, vitest-tested with measured values as inputs); the render loop measures headless, once per layout, reusing the checker's own measurement through a `&layout=` print-page override that lays the slide's slot content into the target layout with its own `overrides` aside, so every layout is judged by its own geometry. The MCP `fits` tool mirrors it, and the FOLIO-OVF-001 message now ends by naming `folio fits <deck>/<id>`. See `spec/slides/overflow.md`.

**2026-12-01, rounded corners in the pptx.** The user's "also improve export as round corner has poor export", answered "PPTX: wrong radius". Every `roundRect` the deck writer emits now carries its `adj` (radius / short side x 100000 in EMU, clamped to 50000; `packages/server/src/pptx/geometry.ts`) instead of PowerPoint's default 16667; a shape rect is written on the stroke-inset box the editor's SVG draws; text, card and callout blocks with a block style radius, square before, are rounded text boxes; a 0 pt stroke draws no line. A shape rect with a radius beyond half its short side stays a half-round end in PowerPoint where the editor's SVG draws elliptical corners (`spec/slides/pptx-export.md`).
**2026-12-01, inbox board polish.** The user's "consider improve the inbox page", with four approved changes (`spec/comments/board.md`): an empty column collapses to a 44 px rail on a wide screen and opens again as a drop target while a card is dragged over it; cards and the chat header name the page ("p. 12 · s029", `page` on every inbox row, from the deck order); "Mark all read" beside the unread count (`POST /api/inbox/read-all`, the board's scope); "Group cards by page" in Board settings (every column but Queue). Both read routes now publish a `read` stream event, so opening a chat drops its dot and the count at once.
**2026-12-01, reviews and the Review mode.** The user's "add a review mode, which the right panel becomes reviews each agent gives, which acts like comments but this time agents speak first ... agent can, e.g. use @ to cite pages ... it could use the same control board as comments". A review is a comment record with `kind: "review"` whose first message is the agent's, so it lands in the board's Your turn column (the column formerly named Review, renamed so the words never collide; the view id stays `review`). `@s012` in its text cites a page, parsed by pure core `parseCites` against the deck order; an unknown id refuses the write. `folio review add|list` and MCP `add_review`/`list_reviews` write and read them; the editor gains a third mode, Review (`?mode=review`), read-only like View, whose panel lists every review of the deck grouped by agent with clickable page chips; the board gains a Comments | Reviews | All switch (`kind` in the URL). See `spec/comments/reviews.md`.
**2026-12-01, large exports download fast.** The user's "also, large file export have download issue (ie too slow maybe)". Measured on a copy of `canterbury-report` (49 slides): the PDF took 25 s and was 110 MB (108 MB of pictures at 450 to 1,300 ppi), the PowerPoint 55 s (20 s of it notes thumbnails for a deck with no notes), and the page pulled each file whole into a blob before the browser saw a byte. Now every Download item posts with `?link=1` and hands a short-lived GET link to the browser's own download manager (progress, no copy in the tab); print pages resize raster pictures to 3x their printed size (288 ppi) before `page.pdf`; the PowerPoint captures thumbnails only for noted slides on up to four print pages at once; the folio zip stores already-compressed files. After: PDF 13 s and 52 MB, notes PDF 7 s and 22 MB, PowerPoint 19 s, folio deck 2 s (`spec/slides/export-speed.md`).
**2026-12-21, secondary data in decks.** The user's "consider set a rule that all deck data must be secondary if the raw data is big, so that we canstill work on secondary data for visuals when the deck will be transferred to my pc", with a 5 MB per-file limit, all three enforcements and "rule only, migrate later". A non-image deck file over 5 MB (5 x 1024 x 1024 bytes) outside hidden folders is raw data, decided by one core function (`isRawDataFile`, `packages/core/src/secondarydata.ts`). `folio check` reports it as the deck-level FOLIO-DAT-001 (baselined in `.folio/data-warnings.json`); `folio deck export` leaves it out unless `--include-raw`, never reading it, and lists it in the manifest's `skippedRaw`, the README and its output, so the desktop app's offline copy skips it; `folio deck import` names what was left out. Agents keep the plotted series in the deck and record the raw path with `folio_hook.write_source` (`<file>.source.json`); the skill and `folio prompt` say so (`spec/slides/secondary-data.md`). Existing oversized decks are untouched.
