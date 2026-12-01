# Slides: fast downloads of large exports

## Demand

- "also, large file export have download issue (ie too slow maybe)"
  *(user, 2026-12-01)*. The user reaches the editor through an ssh port
  forward from Windows (`localhost:4320` to fornax), so every byte of an
  export crosses a WAN link.
- Measured on a copy of `canterbury-report` (49 slides, about 200 raster
  figures, 153 MB of `fig/`) before the change *(2026-12-01)*: the PDF took
  25 s to build and was 110 MB, of which 108 MB were pictures embedded at
  450 to 1,300 pixels per inch; the PDF with notes the same; the PowerPoint
  took 55 s (33 s capturing slots, 20 s capturing notes thumbnails for a
  deck with no notes) and was 37 MB; the folio deck took 7 s and was 152 MB.
  The page fetched every file whole into a blob before the browser saw it,
  so nothing showed progress while the bytes crossed the link and the file
  sat in the tab's memory twice.

## Behaviour

### The browser's own download carries the file

- Each Download menu item (PDF, PowerPoint, Folio deck, PDF with notes)
  posts to its route with `?link=1`. The server builds the file as before,
  keeps it in a temporary folder of its own (under the system's temporary
  folder, never in the workspace), and answers JSON:
  `{ url, file, bytes, slides, warnings, stale, approximations }`.
- `url` is `<deck>/downloads/<id>`, a GET with a random 128-bit id. It
  answers the file from disk with `Content-Length`,
  `Content-Disposition: attachment; filename="<name>"`, its content type
  and `cache-control: no-store`. The page starts it with a hidden
  `<a download>` click, so the browser's download manager streams it to disk
  and shows its progress and size; the page never holds the bytes.
- A link is removed once it has been sent whole, or 10 minutes after it was
  made if it never was; the temporary folder is removed when the server
  stops. An unknown, expired or other deck's id answers 404.
- Without `?link=1` each route still answers the bytes themselves, as
  before, for scripts and tests.
- The toast says "Exporting <format>…" while the server builds; then
  "Downloading <name> (<size>)" with the same warning, still-drawing and
  pictures counts as before, gone after about 4 s; or
  "<format> export failed: <reason>".

### Pictures in a PDF are embedded at three times their printed size

- Before `page.pdf`, the print page replaces each raster picture (PNG,
  JPEG, WebP, read from the file's own type) whose pixels exceed three times
  its printed size, in CSS pixels, by a copy resized to exactly that:
  288 pixels per inch of the printed page, the scale the PowerPoint export
  already captures its pictures at (`SCREENSHOT_DEVICE_SCALE`). A slide
  shown full screen on a 4K display (3,840 px across 1,280 CSS px) needs no
  more. The copy is resized with the browser's high-quality filter in Web
  Workers, PNG stays lossless PNG with its transparency, and JPEG is written
  as JPEG at quality 0.95.
- A picture is left alone when it is SVG or GIF, already within that size,
  or the copy would save less than a third of its pixels; `object-fit`
  (`contain`, `cover`, `fill`, `scale-down`) is honoured, and `none` is
  left alone. The size rule is a pure function, `pictureTarget` in
  `@folio/core`.
- It applies wherever a deck is printed: the Download menu's PDF and PDF
  with notes, `folio pdf`, and the PDF inside `folio deck export --pdf`.
- "Printed size" is the size on the page being printed: on a notes page the
  slide is drawn at about half width, so its pictures are kept at three
  times that smaller size, still 288 pixels per inch of the notes page.
- Checked by eye and by numbers on `canterbury-report` page 13 (faint,
  half-transparent structure panels stacked): against a 3x browser
  screenshot of the same slide, the old PDF and the new one rendered at
  288 dpi differ from it by the same amount (mean 7.6 of 255 over the
  figure area, almost all of it text anti-aliasing).

### The PowerPoint captures less, in parallel

- A notes slide's thumbnail is captured only for slides that have speaker
  notes; a deck without notes captures none.
- Slots and thumbnails are captured by up to four print pages at once, each
  holding its share of the slides in deck order; the captures are the same
  pictures at the same 3x scale.

### The folio deck stores pictures as they are

- Files already compressed (PNG, JPEG, GIF, WebP, PDF, zip, pptx, woff) go
  into the `.folio.zip` stored, not deflated again; the bytes inside are the
  same and the manifest's sha256 values do not change.

## Never

- Fetching a whole export into the page (`fetch` then `blob` then an
  object URL): no progress while it crosses the link, and the file held in
  the tab twice. *(user, 2026-12-01)* Superseded the blob download in
  `pdf.md`'s Export button.
- Lowering a picture below three times its printed size, or re-encoding a
  PNG lossily, to make a file smaller.
- Rasterising an SVG figure to shrink it: it stays vector.
- A download link that lives in the workspace, or never expires.
- Resizing from a non-premultiplied decode into a float16 canvas (tried
  2026-12-01 to keep faint colours exact): it drew dark rims around faint,
  half-transparent shapes. The 8-bit premultiplied resize matches the
  browser's own drawing.
- More than four capture pages: eight were no faster (19.7 s against
  19.6 s on the measured deck).

## Status

- The server reports no progress while it builds; the toast says
  "Exporting <format>…" until the link is ready, and the browser shows the
  transfer itself.
- An export is rebuilt in full every time; unchanged slides are not reused
  from an earlier export.

## Measured

On a copy of `canterbury-report` (49 slides), served from this branch on a
free port and timed through the same routes the menu uses (build: the POST
until its answer; the link's GET then took under 0.4 s on loopback). Over
the user's ssh link (about 20 MB/s measured from fornax to the PC) each MB
adds about 0.05 s.

| Export | Before: build, size | After: build, size |
|--------|---------------------|--------------------|
| PDF | 25.1 s, 110.2 MB | 13.1 s, 52.0 MB |
| PDF with notes | 25.1 s, 110.2 MB | 6.7 s, 22.3 MB |
| PowerPoint | 54.7 s, 36.9 MB | 18.7 s, 36.9 MB |
| Folio deck | 6.9 s, 152.0 MB | 2.0 s, 157.0 MB |

Where the PDF's time went before: 20.8 s in Chromium's `page.pdf` embedding
108 MB of pictures at 450 to 1,300 pixels per inch; after: 2.6 s resizing,
7.8 s printing. The PowerPoint: 36 s with the thumbnails left out on one
page, 19.6 s on four. The folio deck grows by 5 MB because pictures are
stored rather than deflated again, for 5 s less work.

## Where it lives

`packages/server/src/downloads.ts` (the link store, the GET route and the
link-or-bytes reply every export route uses),
`packages/server/src/printpictures.ts` (the in-page resize before
printing), `packages/core/src/picturefit.ts` (`pictureTarget`),
`packages/server/src/pptx.ts` (parallel capture, thumbnails for noted
slides), `packages/server/src/deckexport.ts` (stored entries),
`packages/web/src/api.ts` and `packages/web/src/editor/exportText.ts`.

## Checks

`packages/core/test/picturefit.test.ts` (the size rule);
`packages/server/test/downloads.test.ts` (a link serves the file once with
its length and name, then 404; another deck's or an unknown id is 404; the
route without `?link=1` still answers bytes);
`packages/web/test/exportText.test.ts` (the toast text);
`packages/server/test/slideshares.test.ts` (the capture pages' shares);
`e2e/export-pdf.mjs` (the download arrives through the link, no blob URL is
made, and an oversized picture is embedded at 3x its printed size, not at its
own size); `e2e/export-pdf-notes.mjs`, `e2e/pptx-export.mjs`.
