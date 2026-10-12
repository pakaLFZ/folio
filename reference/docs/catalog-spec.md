# The catalog: every slide is an instance of a general kind

## Demand

**A slide spec names a kind and its content, and the kind's code owns every standard** *(user 2026-10-09: "use
the form of catalog, focus on windows only")*. Before this, each spec carried fully expanded plotting flags:
`--no-fog` sat in 58 spec files and `--cell-box-pt` in 57. Each change of standard was re-taught across about nine
files, and the copies drifted apart, reaching ten cell sizes and three key-box positions.

**One standard, with named compatibility only where a page cannot meet it** *(user 2026-10-09: "I am pretty not happy
about this multiple standards. if they cannot migrate the consider create compatibility settings, otherwise
standardize them")*.

**Kinds are general page structures, not topics** *(user 2026-10-09: "I only value generalized type of pages and niche
page may be a result of poor standardization"; "no need for glazer as a specialized page, its a niche case")*. A new kind
needs at least five live pages, or the user's say-so.

**Converted pages must look good before they replace anything** *(user 2026-10-09: "can u make sure they look
good?")*, and nothing is deleted *(user 2026-10-09: "do not delete data. we can put them to .archive")*.

## Behaviour

**An instance is a short TOML file:** `kind`, `deck`, `slide_id`, a `[text]` table, and the kind's own parameters.
Nothing else. Parameters are content: which bands, which frames, which atoms move, which view, panel titles. They are
never flags, box sizes or colours. `catalog.validate` checks an instance against the kind's JSON Schema
(`jsonschema`, MIT, 4.26.0, already in `.venv` as a dependency of `mcp`) and names the bad key by its path.

**Every standard value lives in `slidekit/kinds/standards.py`:** looks, cell boxes, profile width, key and legend
boxes, axes, mark presets and arrow legends. A kind reads its values from there. A page that cannot meet a standard
says `profile = "compat-<name>"`, and the reason goes on the line above. The named profile is defined once in
`standards.py`; there are no unnamed overrides.

**The kinds** (live page counts in week 7, 2026-10-09):

| Kind | Page structure | Pages |
|---|---|---|
| `profile-pictures` | energy profile on top, N structure pictures in a row below (or the first one beside the profile when there are four), cavity key, optional arrow legend; no profile is allowed | about 35 |
| `angle-profile-pictures` | the four-piece grid: rotation angle over profile at left, pictures at right (alias `turn-page`) | 13 |
| `trend` | slide 306: plot left 433.3 pt with a fit line, 2 x 2 pictures right (alias `barrier-fit`) | 5 |
| `note-figure` | justified note left, one figure right (the abstract) | 12 |
| `plots-note` | one or two wide plots with a short note or table | about 12 |
| `pictures` | structure pictures only | about 8 |

**A page no kind can carry** says `kind = "custom"` and keeps its literal `[[job]]`s. Every build of it prints a warning
that names the standard flags it copies. If more than a handful of pages need `custom`, the kinds are widened, not
multiplied.

**`catalog.doc()` writes `spec/deck/catalog.md`:** every kind, its parameters with their types and defaults, and the
user rule each standard comes from. It is generated, never edited by hand. CLAUDE.md links to it instead of restating
rules.

## Never

**json-render itself was rejected.** It is React and has no .pptx output (doc/07). Only its catalog idea was kept.

**Topic kinds are not built.** `co2-bands`, `glazer-tilt` and `local-band` were proposed and dropped *(user
2026-10-09)*.

**Per-family legacy profiles that reproduce today's ten cell sizes are not built.** They would rebuild the mess this
change removes.

## Status

**Measured motion-legend content (2026-10-12 implementation in progress).** The 03 formate examples' actual
start/highest/end captures require one, two or three motion-symbol kinds. Optional `legend.kinds` records that
measured union as content; omitted kinds retain the current complete legend. Labels, glyph dimensions and fonts
remain the existing ones. Fifteen examples fit the existing 234.4 pt bottom-right box after unused entries are
omitted. The two examples needing all three kinds (720/721) use `compat-full-motion-legend`, reusing the existing
316 pt subtitle-legend width at the existing bottom-right edge. The long 724 caption stays exactly unchanged:
its two measured kinds fit the original box. Scratch proof: `.script/out/alf-remake/legend03-fit/`, 51 frame gate
records and 17/17 successful original-word/font legend captures. Defaults, vocabulary and demand are unchanged.
Implementation is followed by expansion/layout checks, one complete 03 rebuild, saved-deck checks and individual
page renders.


**Native-table note placement (2026-10-12 implementation).** A thirteen-row right-hand table leaves too little
space for the existing Pi note below it. `note-figure`'s `plot-note-left` arrangement reuses the existing 200 pt
trend plot and `trend_note` box under it, with the native table at the right and the existing caption line at 508 pt.
The source text, table font and data stay intact; this adds no dimension or vocabulary rule. The table does not
move this left-hand note. Validation is the usual expansion, layout, live text-fit and full-page rendering checks.

**Planned in doc/08; this section moves as the steps land.** Part A (quiet builds) is done 2026-10-09. The goldens are
frozen in `.script/out/catalog-golden/2026-10-09/`. Specs without `kind` still build until the rollout is complete;
then they are refused.

**`profile-pictures` is built and tried (2026-10-09).** `co2_specs.py` now writes its 16 pages as instances to
`.script/out/catalog-convert/co2/`, and `check_content.py` finds all 16 identical in content to their old specs; it
also flags a changed view, CO2 site or frame (negative test). Four trial pages, 901 to 904 after BIN in
week-7_co2-movement-2 (copies of 331, 400, 401 and 413, one per arrangement), drew, passed `--only check` and
`text_rules.py`, and render like the old pages (`.script/out/catalog-review/trial-1/pair-*.png`). One standard was
added on the way: a two-row page (four pictures) keeps cell 124, because its 179 pt boxes take at most 126.6.
Instances name the title and subtitle placeholders `title` and `subtitle`, found by placeholder type, because the same
placeholder is "Subtitle 3" in one deck and "Subtitle 4" in another.

**All 57 live week-7 specs are converted (2026-10-09)**, every one identical in content to its old spec by
`check_content.py` (names it treats as the same: `fig:key` = `fig:k`, `fig:fits` = `fig:extra`, a page of pictures only
lettered from a; a key's frame is not content). Generators write to `.script/out/catalog-convert/<deck>/`: co2 (16
and the 415 trend), co2-moving (7), glazer (5), story2-part1 (5, 333 as `custom`), cavity-swap (323-326, from
`cavity_swap_specs.py`), story5 (730-747 and the abstracts 347, 416, 508, 600, from the one-off
`.script/out/catalog-convert/story5_convert.py`). Four kinds carry them: `profile-pictures` (with an optional side plot,
two rows for five or six pictures, supercell pictures), `trend`, `note-figure` (note-left, abstract, figure-left,
figure-only), `custom`; the planned `plots-note` and `pictures` kinds were not needed.

**Second trial (905-912, one page per new arrangement):** all draw and pass check, except 906 (slide 335), whose
74-character subtitle runs under the key; the house limit is 65 characters, so its subtitle is to be shortened (Pi) at
roll-out. Fixed on the way: supercell pictures fill their box and carry no LC/SC text; frame-by-frame pages mark every
formate at every frame ("formates-always"); a lone structure file is drawn without guest context; a check refuses a
box on the title or subtitle text. Known script defect (Fornax structure_views, not changed here): `--cell-box-pt fit`
under an overlaid title measures 0.1 pt more than fits; trend supercells use a fixed 120.

**Not rolled out yet:** no live page has been replaced.

## Where it lives

The code is `slidekit/catalog.py`, `slidekit/kinds/standards.py` and `slidekit/kinds/<kind>.py`.

## Checks

| Check | What it does |
|---|---|
| `check_content.py` | Same bands, frames, sites, views, cells and slide text as the golden |
| `check_expansions.py` | Per-job diff against the last expansion |
| `slide_build --only check` and `text_rules.py` | Run on every rebuilt page |
| Review sheets | Old and new pages side by side, in `.script/out/catalog-review/` |
