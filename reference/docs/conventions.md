# Deck conventions

## Demand

- **No overlap and no wrap.** Labels and captions are one line; nothing sits on a picture's atoms; limits are
  enforced, not eyeballed. *(user, 2026-10-02)*
- **The agent saves a deck after each section passes check**, having first copied any hand edit in the deck into the
  specs. The build tools themselves never save. *(user 2026-10-09: "u save directly its alright this is for data
  safety"; replaces "the agent never saves a deck")*
- **Figure labels and captions** are the user's: e.g. "(a) Rigid rotation". *(user, 2026-10-02)*
- **The caption is a black note line at the bottom of the slide**, free for any explanation, one line. It replaced
  the grey caption line under the top figure row. *(user, 2026-10-02)*
- **Slides after the slide titled BIN are archive**: kept for reference, not presented, not rebuilt. *(user,
  2026-10-02)*
- **Slide titles are one scheme across the week's decks** *(user 2026-10-08: "the slide title is not consistent right
  now"; scheme agreed between the two deck sessions, "agreed. proceed")*:
  - Title = `SUBJECT (ROUTE)`, upper case. ROUTE is exactly `ONE STEP` or `TWO STEPS`, on every page that shows a
    band; a page with no band (relaxation only) has no parentheses.
  - A divider's title is the SUBJECT alone, and the pages under it repeat it word for word (no "WITH" against "HAS").
  - The subtitle is one sentence-case sentence saying what the page shows: no full stop, no "stepwise" or
    "concerted". A frame-by-frame page says "How the swap happens, frame by frame".
  - CO₂ is written with the subscript everywhere, title slides too. A guest staying in its cavity is "with CO₂", one
    moving between cavities "with travelling CO₂", never "held".
  - Week 7: title slides "CAVITY SWAP (EMPTY FRAMEWORK)" and "CAVITY SWAP WITH CO₂"; SUBJECTs CAVITY SWAP, LOCAL
    CAVITY SWAP, CO₂ IN LARGE CAVITIES, CO₂ IN SMALL CAVITIES, CO₂ IN LARGE AND SMALL CAVITIES, CO₂ ON PATTERN B,
    CAVITY SWAP WITH TRAVELLING CO₂. The legend of a band says its route ("One step: 0.913 eV").
  - The route word follows how the band was built, not what it relaxed into: a band built as one step stays ONE STEP
    even when it relaxes through an intermediate at the two-step height *(user 2026-10-08, "by construction";
    retrospective `doc/06` E5)*.
- **One barrier per band, the highest CI-NEB image's energy above image 0**, in every profile legend, trend point and
  caption of every deck *(user 2026-10-09: "I would say highest image"; doc/06 D3)*. `profile_compare.py` legends
  default to it (the spline maximum only with `--barrier spline`), and `barrier_fit.py` uses `--rule top`. The spline
  maximum differed by up to 0.017 eV.
  A "*" after the value marks a drawn band (the CI-NEB, else the NEB) that did not converge; a converged CI-NEB has no
  star, whatever its plain NEB did *(user 2026-10-09: "只要CI NEB收敛了就不需要*"; the earlier rule starred an unconverged
  plain NEB)*. `profile_compare.py` and `barrier_fit.py` write it; no star is typed.
- **At most two irregular profiles share one panel**: a page with more splits into pages *(user 2026-10-08 on slide 501:
  "too messy")*.
- **Every trend page follows week-6 slide 306**: the rule is in `deliverables/CLAUDE.md` "Pages with guests", and the
  template is `co2-trend` (or the kind `barrier-fit` for formate-only pages). Before designing any new figure kind,
  look for one in earlier weeks' decks first *(user 2026-10-09; week 7 took four trend designs before 306 was found)*.

## Behaviour

- Templates: `template_nus.pptx` (ICL theme, Deng group and NUS logos on title and closing layouts, in use) and
  `template.pptx` (no NUS logo, older). Both share layout names; every layout has plain, `Smoke`, `Khaki` and
  `Black` variants. A slide's background changes by changing its layout (`set_layout`), never by a manual fill
  or font colour.
- Boxes a build fills are named: `fig:<x>` for pictures, `label:<x>` for their labels, `caption` for a caption.
  `name_boxes.py --slide-id ID` lists ids and names; `ID=NAME` renames.
- `deck_map.py WEEK [--deck NAME]` prints every slide's position, id, live or archive, whether it has a slide spec
  and a build record, its layout and title: the first call of any slide work. Archive is decided in one place,
  `slidekit/archive.py` (after the first slide whose title is BIN); `slide_build` refuses an archive slide without
  `--archive`, `fig_find` skips archive slides without `--archive`, `figure_log` marks their uses "(archive)".
- Start a deck session with pptlive `read status`. Copy slides between decks with `deck_import.py`.
- A built slide ends with pptlive lint clean and every text box on one line.

## Never

- Cropping in the deck to fit a picture drawn at another aspect; pictures are drawn at the box's size.
- Template image boxes ("Image 1", "Image for graph") treated as picture placeholders: they are rectangles;
  a picture is added at the box and the rectangle deleted.

## Status

- pptlive `shape_crop` takes points of the picture's native size, not its displayed size. *(from code)*
- If the pptlive MCP server dies with `No module named 'mcp.server.fastmcp'`, `mcp` 2.x was pulled in:
  `uv pip install --python .venv/Scripts/python.exe "mcp<2"`.
- A pptlive MCP call hung 80 minutes once (2026-10-02) while the deck was being edited by hand; its edit had
  applied. Re-read the slide before retrying.

## Where it lives

`.script/deck_map.py`, `.script/slidekit/archive.py`, `.script/name_boxes.py`, `.script/deck_import.py`, `.script/fields.py`, `.script/add_nus_logo.py`,
`.mcp.json` (pptlive MCP from `.venv`).
