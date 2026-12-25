# Slides: pasting and dropping images

A picture put on a slide from the browser: pasted from the system clipboard
(a screenshot, an image copied in a browser or a file manager) or dropped as
a file onto the slide. Split from `drawing.md` (2026-11-24), which holds
element copy, cut, paste and delete, as it nears 500 lines.

## Demand

- "I realized I cannot paste images into folio, can u add that feature now"
  *(user, 2026-11-24)*. Reading: until now a figure slot's picture was set
  only by an agent (`folio patch`), and Ctrl+V pasted only folio's own
  copied elements and slides. The editor now takes an image from the system
  clipboard or from a dropped file and puts it on the slide as a figure.

- "make it like ppt, which menas I can deform pic" *(user, 2026-11-24)*,
  asked after learning a picture could not be deformed (a plain image was
  always drawn whole inside its box, `object-fit: contain`), then "but like
  the 2 edge (not side) points keeps width height ratio" *(user,
  2026-11-24)*. Reading: as in PowerPoint, a picture is stretched to its box;
  a side handle (an edge's midpoint) deforms it, a corner handle keeps its
  width-to-height ratio, and Shift on a corner deforms freely.

## Behaviour

- **Paste.** In Edit, with focus outside a text slot, an input, a menu or a
  dialog, Ctrl+V (Cmd+V on macOS) whose paste carries an image file pastes
  the image. Pasting into a text slot keeps the text behaviour
  (`editing.md`: plain text); a paste with no image file keeps today's
  element and slide paste (`drawing.md`).
- **Which paste wins** (after folio's own last copy and items another
  program copied, `live/clipboard.md`). A paste carrying an image file pastes the image;
  otherwise folio's own copy (element or slides) is pasted as before. So that
  an image on the system clipboard is always newer than folio's last copy,
  every copy in the editor also writes the system clipboard: slides as their
  JSON (as before), a text element as its plain text (as before), any other
  element as `{"folio": "element", "name", "role", "content"}`. A copy in
  folio therefore replaces an older screenshot on the system clipboard.
- **The element menu's Paste** (right-click) reads the system clipboard
  (`navigator.clipboard.read`); when it holds an image, that image is
  pasted at the right-click point (onto the element, when the menu was opened
  on a figure); otherwise the element copy is pasted as before. When the
  browser refuses to read the clipboard, the element copy is pasted. The row
  is offered whenever there is an element copy or the browser can read the
  clipboard.
- **Drop.** An image file dropped onto the slide in Edit is put there the
  same way: dropped onto a figure slot it replaces that figure's picture;
  elsewhere it adds a figure with its top-left corner at the drop point. The
  browser no longer opens a file dropped onto the slide. Several files
  dropped at once: each image is added, the next one 12 pt right and down.
- **Where the file goes.** The browser uploads the bytes to the server
  (`POST /<deck8>/figures`, the raw body, at most 25 MB as for comment
  attachments), which saves them inside the deck as
  `fig/pasted-<yyyymmdd-hhmmss>-<4 hex>.<ext>` (the folder the folio skill
  tells agents to copy pictures into), atomically, never over an existing
  file. Only images are taken, decided by the bytes, not the name or the
  declared type: PNG, JPEG, GIF, WebP and SVG; anything else is refused
  (415) and the editor says so. The slot holds the path relative to the
  deck, so no `FOLIO-FIG-005` ("outside the deck") and no
  `FOLIO-FIG-001` (missing file).
- **Traced as pasted.** Beside the image the server writes its trace file,
  `<image>.trace.json`, of kind `pasted`:
  `{"trace": 1, "kind": "pasted", "file", "name", "type", "by": "user",
  "at", "output": {"sha256", "bytes"}}` (`name` is the file's name as the
  browser gave it, `image.png` for a screenshot). So a pasted picture is
  traced by its file (`provenance.md`): no `FOLIO-FIG-002` "untraced"
  note; `folio trace` prints `pasted by user in the editor at <time>
  (from <name>)`, the sha256 and whether the image is still the one pasted;
  an image edited afterwards gets `FOLIO-FIG-004`. No redraw line: nothing
  can draw it again.
- **Where it lands** (one write, the same revision-checked write as element
  paste):
  - with a figure slot selected (a slot of the layout or an added one), its
    content becomes the new path; its box stays;
  - otherwise a new added slot `fig:<next free name>` (`fig:a`, ...)
    of role `figure` on the current slide, centred on the slide, or with its
    top-left corner at the right-click or drop point. Its box keeps the
    image's aspect ratio: the image's own size at 0.75 pt per pixel, shrunk
    to fit within 80% of the slide's width and height, and moved so that it
    lies wholly on the slide. An image whose size cannot be read (an SVG
    without one) is taken as 4:3.
  - The new figure is selected. It is real content, not a draft.
- While the upload runs the editor shows "Pasting image ..."; a refusal
  (too large, not an image, the deck gone) is shown as an error notice and
  nothing is written.

### Deforming a picture (PowerPoint)

- **`fit`.** A figure slot may carry `"fit": "fill"` (in the pack or as
  a slide override, `overrides.slots.fig:a.fit`): its plain image is drawn
  stretched to exactly the slot's box, so its width-to-height ratio is the
  box's. Without it (or with `"contain"`) the image is drawn whole inside
  the box as before, so every existing deck looks as it did. `fit` on a
  slot of another role is refused by name. A hook's figure (drawn at its
  box) ignores it.
- **Every output** draws it the same way: Edit, View, present, rail
  thumbnails, `folio shot`, PDF (one renderer), and the PowerPoint
  export, where a PNG, JPEG or GIF with `fit: "fill"` is the original
  picture stretched to the box (`<a:stretch><a:fillRect/>`), not a
  screenshot.
- **Resizing in the editor.** Dragging a handle of a figure whose content is
  a plain image (not a hook) writes its box and `fit: "fill"` in one write
  (one undo step):
  - a side handle (the midpoint of an edge) deforms it: only that side
    moves;
  - a corner handle keeps the width-to-height ratio: the box's own ratio
    once the slot is `fill`; for a slot still `contain`, the image's own
    ratio, so the first resize turns the frame into the picture's shape and
    never distorts it;
  - Shift with a corner drag deforms freely (the reverse of shapes and text
    boxes, where Shift keeps the ratio, as in PowerPoint).
- **Pasted and dropped images** are created with `fit: "fill"`; their box
  already has the image's ratio, so nothing looks different until a side
  handle deforms them. Replacing the picture of a selected figure keeps that
  slot's `fit` and box.
- **Reset aspect ratio.** The element menu of a figure with `fit: "fill"`
  has a row "Reset aspect ratio": one write that keeps the box's left, top
  and width and sets its height to the image's own ratio (PowerPoint's
  Reset Picture & Size). Nothing is added to the Slide tab.

## Never

- Changing how an existing figure is drawn without the user touching it:
  `fit` defaults to `contain`, and only a handle drag, a paste or a drop
  writes `fill`.
- Distorting a picture on its first corner resize: a `contain` slot keeps
  the image's ratio.
- A "lock aspect ratio" or "Reset aspect ratio" control in the Slide tab.

- Embedding the image in the slide JSON (a data URL): a slide holds the
  path, the deck folder holds the file.
- Saving a pasted image outside the deck, or writing its absolute path into
  the slot (`FOLIO-FIG-005`).
- An image paste that overrides typing: inside a text slot Ctrl+V is text.
- Choosing between the image and folio's copy by a timer or by asking: the
  paste event decides (an image wins), and every folio copy writes the
  system clipboard so the image is never older than it. Ctrl+V waits for
  that event; only a browser that fires none outside a text field gets
  folio's own paste after 100 ms.
- A control for pictures in the Slide tab (`process/collaboration.md`).
- Taking a file as an image by its name or declared type alone.
- A guessed source for a pasted image: the trace says it was pasted, by whom,
  when and from which file name, nothing more.

## Where it lives

`packages/core/src/imagefile.ts` (the kind from the bytes, the safe
name), `packages/core/src/figuretrace.ts` (the `pasted` record),
`packages/server/src/figurepaste.ts` (the upload route, the file and its
trace), `packages/server/src/hooks/figurefiles.ts`,
`packages/cli/src/boxcmd.ts` (`folio trace` lines),
`packages/web/src/editor/imageFigure.ts` (the box and the patch, pure),
`elementGeometry.ts` (the element and the pt under a pointer),
`packages/core/src/pack.ts` (`fit`), `overrides.ts` (refused off
figures), `packages/web/src/slide/FigureSlot.tsx` (drawn stretched),
`slotBoxes.ts` (picture items, `fit` written with the box, reset ratio),
`shapeModel.ts` (`resized` with a ratio), `shapeDrag.ts` (corner
keeps, Shift deforms), `packages/server/src/pptx/deck.ts` (stretched
picture),
`packages/web/src/editor/imagePaste.ts` (paste and drop listeners, the
upload), `elementCommands.ts`, `slideKeys.ts`, `ElementMenu.tsx`.

## Checks

`packages/core/test/imagefile.test.ts` (kinds by bytes, refusals, names),
`packages/core/test/figuretrace.test.ts` (a pasted record reads back),
`packages/web/test/imageFigure.test.ts` (fit, aspect, clamping, next free
name, replace onto a selected figure), `packages/server/test/figurepaste.test.ts`
(saved under `fig/`, trace file, refusals, no FIG-002/FIG-005),
`e2e/paste-image.mjs` (a PNG pasted with Ctrl+V adds `fig:a` on disk;
pasted onto a selected figure replaces it; a file dropped onto a figure
replaces it and one dropped elsewhere lands at the drop point; Ctrl+V in a
text slot adds no figure; after a shape is copied Ctrl+V pastes the shape;
`folio check` gives no FIG-002 or FIG-005; `folio trace` says "pasted by
user"; bytes that are not an image are refused with 415),
`packages/web/test/pictureResize.test.ts` (side handle deforms, corner
keeps the box's or image's ratio, Shift deforms, only plain-image figures
are pictures, fit written with the box and not by a move, reset ratio, a
pasted image stretched, fit refused off figures), `e2e/image-resize.mjs` (side
deform, corner keep, Shift corner deform, Reset aspect ratio, the picture's
drawn size on the slide, a stretched picture in the PPTX and its PDF page).

## Status

- Checked in Chromium. In Safari's engine the paste event outside a text
  field arrives (tried on macOS, 2026-12-26); the page asks for it with
  `beforepaste`.
