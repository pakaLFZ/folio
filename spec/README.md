# Feature specifications

Each file records a feature as the user described it. Code follows the spec.
When a description changes, the new demand is first restated to the user and
confirmed, then this folder is updated, and only then is the code changed. A
file holds at most 500 lines and covers one topic.

Every file has the same parts:

- **Demand**: what the user asked for. A line marked *(user, date)* is the
  user's own description, quoted where the words matter. A line marked
  *(from code)* was written down from what folio does and has not yet been
  confirmed by the user. Where the two disagree, the user's line decides.
- **Behaviour**: what a person or an agent sees, stated so that it can be
  checked.
- **Never**: the designs that were tried or proposed and rejected, so they are
  not built again.
- **Status**: where the code does not yet meet the demand.
- **Where it lives** and **Checks**: the code and the tests that hold it.

The standing priorities are that **text never shrinks to fit** (a slot that
holds too much is a warning, never a smaller font), that **a warning never
fails a build**, and that **parallel writers never share a file** (one file per
slide, per comment, per slot state). The design record behind all of this,
with the survey and the order of work, is `PLAN.md`; the warning model is
`WARNINGS.md`; the editor's visual system is `theme/cavitas/` and
`packages/web/PRODUCT.md`.

| Folder | File | Topic |
|--------|------|-------|
| `slides/` | `packs.md` | Portable template packs: theme, layouts, slots, roles, aliases, export and import; the Slide tab's template manager |
| | `rich-text.md` | Per-character formatting in slide text and editable PPTX runs |
| | `links.md` | In-deck hyperlinks: inline `[text](#s012)` / `[text](https://...)` and a whole-slot link, followed in the viewer and present mode, kept in PDF and PPTX |
| | `latex.md` | Inline and display LaTeX mathematics in text slots and editable PPTX Office Math |
| | `lists.md` | Bullet and numbered lists in text slots, editing keys and PPTX bullets |
| | `overflow.md` | Line limits per slot, measured in the rendered page; never shrink; warnings only |
| | `tables.md` | Table slots, named table styles, the `below` flow of any slot |
| | `shapes.md` | Shape slots: rectangles, ellipses and circles, arrows and lines; named shape styles and colours; text inside a shape; `folio shape add` |
| | `drawing.md` | Drawing on the slide: the Shape and Text box tools and popovers, alignment help, and every element's copy, cut, paste and delete |
| | `images.md` | Pasting and dropping images onto a slide: saved under the deck's `fig/`, traced as pasted, a new `fig:<x>` or the selected figure replaced |
| | `references.md` | References by DOI: a pasted DOI becomes `Evans et al., Sci. Adv. 8, eade1473 (2022)` linked to it, on the slide's reference line or at the caret; `folio cite` |
| | `undo.md` | Ctrl+Z and Ctrl+Y over every editor operation, a per-deck history of the user's writes on the server, `folio undo`, `folio redo`, `folio slide restore` |
| | `drafts.md` | Drafts: what the user draws in the editor is a sketch for agents, shown in Edit only; FOLIO-DRF-001 tells agents to draw the real thing |
| | `blocks.md` | Block slots: text boxes and code blocks styled by the pack's named block styles; columns, grow, highlighted code in popular languages; `folio block add` |
| | `overrides.md` | A slide overriding any value its template gives it, validated by the template's own types |
| | `page-numbers.md` | Page numbers: the pack's position, inset, style, format and skip; the deck's on/off and position override; numbering by deck order |
| | `pack-tools.md` | Import a pptx as a draft pack, merge, scripted edits, export as a zip or a pptx, the version rule, `folio pack guide` |
| | `editing.md` | What the user may change in the browser, and how a save meets a worker's edit |
| | `pdf.md` | `folio pdf`: same renderer, canvas size, waiting for figures |
| | `pptx-export.md` | Editable PowerPoint deck export and the Download format menu (PDF, PowerPoint, folio deck) |
| | `shots.md` | `folio shot`: one PNG per slide by id, range, page, change or warning; paginated contact sheets; a slot-box overlay |
| | `deck-export.md` | `folio deck export`: one zip with the deck, its pack, its hook cache and a manifest of every page; `folio deck import` with sha256 checks |
| | `secondary-data.md` | Deck data over 5 MB is raw: kept outside `decks/`, reduced to secondary data in the deck; FOLIO-DAT-001; `folio deck export` leaves it out unless `--include-raw` |
| | `export-speed.md` | Large exports: the browser's own download through a short-lived link, PDF pictures at 3x their printed size, PowerPoint capture in parallel |
| | `vocabulary.md` | The vocabulary bank: the user's words for slide text, one bank per deck inheriting the pack's; FOLIO-VOC-001; user edits recorded; `folio vocab` |
| `live/` | `server-and-addresses.md` | One server per workspace, the port band held across restarts (`folio restart`), `127.0.0.1` and `::1`, `/<deck8>/`, the bootstrap |
| | `home.md` | `folio` alone opens the deck list, starting the server in the background; the default workspace; `folio stop` |
| | `clipboard.md` | Copying between folio and other programs: PNG and plain HTML with a `data-clip` note, both ways; slides and figures as pictures |
| | `folders.md` | Folders: folders under `decks/` that hold decks; the home list, CLI, MCP and `/api/decks` show decks by folder |
| | `vscode-open.md` | `folio open` and `serve --open`: VS Code's tunnel asked for through its CLI socket, stale sockets walked past |
| | `session-opener.md` | From a plain ssh terminal, `folio opener` on the user's machine opens the page at once through the session; `folio connect` |
| | `streams.md` | One event stream per browser, resume, events against readings |
| | `deck-open.md` | Opening a deck fast: fonts preloaded, slides fetched only near the view, background loads after the first slide, file validators, the `/api/decks` counts cache, the desktop's offline copy deferred |
| | `workers.md` | Agents writing slides in parallel through the CLI and the HTTP API |
| | `mcp.md` | The MCP stdio server: CLI verbs as tools for coding agents, same core/server functions |
| | `viewing.md` | Which deck, slide and selection the user has open now: `folio viewing`, `GET /api/viewing` |
| | `front.md` | The desktop app's own pages for any device: the front, a dropped link, what the window offers then |
| | `offline.md` | Saved copies of a device's decks: working on them, and sending the edits back |
| | `outbox.md` | Comments and edits that show at once, wait on disk without a link, and the warning on closing |
| | `present.md` | Presenter mode: `/<deck8>/present`, one slide full-screen, speaker notes, timer, keyboard navigation |
| | `watch.md` | `folio watch`: one line per comment, follow-up or answer the user makes; the folio agent skill, `folio skill install` and `folio quickstart` |
| `hooks/` | `hooks.md` | A template's script that fills any slot (text, figure, table) from what the slot receives |
| | `queue.md` | The hook queue: derived, isolated, fair, paused, rolled out |
| | `python.md` | Python in a TypeScript package: runtimes, `folio_hook`, warm workers, `folio_client` |
| | `provenance.md` | Every hook figure traced (`folio trace`, the PDF entry, "Made by"), called without a deck (`folio hook run`, `folio_hook.call`), redrawn at every box size |
| `comments/` | `region-comments.md` | A region, a sketch and a message on a slide; screenshots and components |
| | `shared-tools.md` | The tools, second row and input bar folio has in common with canvae and narro |
| | `attachments.md` | Files uploaded with any message |
| | `board.md` | The inbox as a task board: Queue, In progress, Your turn, Held, Done; the Comments, Reviews, All switch |
| | `reviews.md` | Reviews: an agent speaks first, cites pages with `@s012`; the editor's Review mode; `folio review add` |
| | `chat-and-following.md` | Every comment a tiny chat; following by the user and by agents |
| | `opening-a-comment.md` | From the board to the slide: region and sketch restored, then and now, drafts |
| | `search.md` | Searching every comment, any status, the whole chat and file names |
| | `questions.md` | Questionnaires an agent asks the user as a message in a comment's chat: single, multi, text and long answers; `folio ask --comment` and `folio answers` |
| `warnings/` | `warning-model.md` | One record per warning, codes, baseline, acknowledgement, output formats |
| `chrome/` | `floating-chrome.md` | Floating button pills, the mode selector in the panel, the page number beside the slide, pages scrolling at 100% |
| `chrome/` | `style.md` | The editor chrome in the cavitas material; contrast; the slide is the scene |
| | `landing.md` | The page at `/`: the deck list with search, sort and archive, the inbox link and the New deck button |
| | `zoom.md` | Wheel and pinch zoom about the pointer, pan, back to fit; overlays follow, measurement does not |
| `process/` | `collaboration.md` | The default way of working: marked-up screenshots, one agent per task in parallel, merge, live server, one full test run |
| | `release.md` | The minimal release: one bundled CLI, the built editor, Node and Playwright only |
| | `platforms.md` | Linux, macOS and Windows: the setup commands, the Python found on PATH, `folio doctor`, portable scripts, CI on all three |
