# Slides: secondary data in a deck, raw data outside it

## Demand

- "consider set a rule that all deck data must be secondary if the raw data
  is big, so that we canstill work on secondary data for visuals when the
  deck will be transferred to my pc" *(user, 2026-12-21)*.
- The user's decisions the same day *(user, 2026-12-21)*:
  - **Threshold**: 5 MB per file. Any data file over 5 MB inside a deck must
    be reduced to **secondary data**, the small reduced data a figure is
    actually drawn from (the plotted series as CSV, JSON or NPZ), kept in the
    deck. The **raw data** lives outside `decks/` on the host and is
    referenced by path. Rendered figures themselves (png, jpg, svg, pdf,
    tiff, webp, gif and the other image formats slides display) are not
    counted.
  - **Enforcement, all three**: (1) a rule in this spec and in the folio
    skill and prompt agents follow when making figures, so every agent keeps
    secondary data in the deck and raw data outside it, with the raw path
    recorded so the data can be made again on the host; (2) a `folio check`
    warning on any non-image file over 5 MB anywhere in the deck folder,
    naming the file, its size and the fix; (3) the offline copy skips raw
    data: `folio deck export` leaves those files out by default, records
    what it left out in the manifest and prints it, and a flag includes
    them.
  - "rule only, migrate later": decks that already hold raw data are not
    changed now.
- Why: the desktop app's offline copy runs `folio deck export` on the host
  and imports the zip on the user's PC. On fornax two decks held 43.6 GB and
  35.0 GB, most of it 2.9 GB `fig/*/cavities-light/camera/plot.json` raw
  files *(from the brief, 2026-12-21)*.

## Behaviour

### The rule

- One limit, `RAW_DATA_LIMIT_BYTES` in `packages/core/src/secondarydata.ts`:
  5 MB, counted as 5 x 1024 x 1024 = 5,242,880 bytes. A file is **raw data**
  when it is larger than the limit (exactly the limit is not), is not a
  rendered image, and sits in no hidden folder of the deck. `folio check`
  and `folio deck export` both decide with this one function
  (`isRawDataFile`).
- **Rendered images**, never counted, by extension (any case): png, jpg,
  jpeg, gif, webp, svg, svgz, pdf, tif, tiff, bmp, ico, avif, heic, heif,
  eps, emf, wmf.
- **Hidden** means any part of the deck-relative path starts with a dot:
  `.folio/` (the hook cache), `.shots/`, `slides/.archive/`, `.git/`. Those
  are never counted, never walked by the check.
- Earlier `*.folio.zip` exports inside a deck folder are not data; they are
  never counted (export never carries them either).
- Everything else counts, wherever it sits in the deck folder: `fig/`,
  `data/`, `comments/` attachments, scripts.

### What an agent does (skill and prompt)

- Keep in the deck only the secondary data a figure is drawn from: the
  plotted series, reduced to what the figure shows (binned, decimated,
  summarised), as CSV, JSON or NPZ, beside the figure, e.g.
  `decks/<deck>/fig/<x>/plot.csv`. Draw the figure from that file, so it can
  be drawn again on any machine that has the deck.
- Keep the raw data outside `decks/` on the host (where it already is, or a
  data folder beside the workspace), never copied into the deck.
- Record the raw path: the script that reduces the raw data writes the
  secondary file and calls
  `folio_hook.write_source(secondary, script=__file__, inputs=[raw, ...])`,
  which writes `<secondary>.source.json` beside it:
  `{"secondary": 1, "file", "sha256", "bytes", "source": {"script",
  "command", "inputs": [{"path", "sha256"}], "at"}}`. The `source` block
  has the shape of a table file's and a traced figure's (`spec/hooks/
  provenance.md`); each input's `path` is absolute, so the host knows where
  the raw data is. The figure's own `save_traced(..., inputs=[secondary])`
  names the secondary file.
- A hook whose inputs name a data file follows the same rule: the file it
  reads is the secondary one in the deck.
- `folio prompt` prints the rule in its Figures lines; the folio skill
  (`skills/folio-deck/SKILL.md`) states it among its first rules.

### `folio check`: FOLIO-DAT-001

- `folio check <deck>` walks the deck folder (stat only, never reading a
  file) and adds one warning per raw-data file:
  `FOLIO-DAT-001` (warning, kind fail, source `data`): "Deck file {path} is
  {size}, over the {limit} limit for data kept in a deck. Keep only the
  secondary data the figure is drawn from in the deck (the plotted series
  as CSV, JSON or NPZ), move the raw file outside decks/ and record its path
  with folio_hook.write_source; folio deck export leaves it out until then."
- It is a deck-level warning: its location names the deck and no slide
  (`slide: ""`), so the human report shows `deck` where a slide id would
  be, and GitHub and SARIF output point at the file itself. Its
  fingerprint's subject is the path, so a file that grows is `updated`, not
  `new`. The last run is kept in `.folio/data-warnings.json` (never
  exported) so `--fail-on new` fires only on a newly oversized file.
- A warning only: it never fails a build and never refuses a write.

### `folio deck export`: raw data left out

- By default the export leaves out every raw-data file of the deck folder
  (with `--with-comments`, of `comments/` too). Nothing under `.folio/` is
  ever left out by this rule: the hook cache is hidden and stays whole.
- `--include-raw` carries them as before. The option is kept in the
  manifest's `options.raw` (true when included).
- The manifest's `skippedRaw` lists what was left out:
  `[{"path": "<deck-relative path>", "bytes": N}]`, sorted by path; empty
  when nothing was. The zip's README lists the same files.
- The command prints one line per file left out (`left out raw data: <path>
  (<size>)`) and how to include it (`--include-raw`). A left-out file is
  never read, so a deck holding files larger than memory exports.
- The editor's Download "Folio deck (.folio.zip)" and the desktop app's
  offline copy (`folio deck export <dir> --out <zip>` on the host) use the
  default and so leave raw data out.

### `folio deck import`

- A zip with `skippedRaw` entries imports like any other: the manifest's
  sha256 list names only the files carried. The import prints one line per
  file left out at export, saying the raw data stays on the host. A zip from
  before this rule (no `skippedRaw`) imports as before.

## Never

- Migrating or deleting a deck's existing raw data automatically ("rule
  only, migrate later").
- Counting rendered images, or anything in a hidden folder, as raw data.
- Two different thresholds for the check and the export.
- Reading a left-out file into memory during export.

## Status

- Done 2026-12-21. Not done: FOLIO-DAT-001 is reported by `folio check`
  (and the MCP `check` tool) only, not by the editor's warning list or `folio status`, and it cannot be
  acknowledged with `folio ack` (acks are per slide). Existing oversized
  decks are not migrated.

## Where it lives

The limit, the image list and the warning in
`packages/core/src/secondarydata.ts`; the deck walk and the stored last run
in `packages/server/src/deckdata.ts`; the check in
`packages/cli/src/check.ts`; the export skip in
`packages/server/src/deckexport.ts` and `packages/cli/src/deckexport.ts`;
the import note in `packages/cli/src/deckimport.ts`; the MCP check in
`packages/mcp/src/render.ts`; `write_source` in
`python/folio_hook/secondary.py`.

## Checks

`packages/core/test/secondarydata.test.ts`: the limit's edge, image and
hidden-path exclusion, the warning. `packages/server/test/deckdata.test.ts`:
the walk skips hidden folders and images, and the stored last run.
`packages/cli/test/rawdata-export.test.ts`: the default export leaves a raw
file out and records it in `skippedRaw`, `--include-raw` carries it, and
`folio deck import` accepts the zip. `python/tests/test_write_source.py`:
the sidecar's shape.
