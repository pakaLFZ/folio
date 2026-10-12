# Chrome: zooming and panning the slide

## Demand

- "add scroll to zoom feature to the slide" *(user, 2026-10-12)*
- Read as: the wheel zooms the slide in the editor's scene about the pointer;
  once zoomed in, the slide pans; a double-click, the `0` key or a small zoom
  chip returns to fit; everything drawn on the slide follows the zoom; line
  measurement never changes with it.
- "for scroll to zoom, make shift default change cursor to drag icon which
  user can left click to drag the page to see different position (part)"
  *(user, 2026-10-12)*. Holding Shift is the pan mode; it replaces the
  Space-drag first proposed.

## Behaviour

- **Fit is the floor.** The slide opens at fit: as large as the space between
  the rail and the panel allows, as before. The zoom is a factor over fit,
  from 1 (fit) to 8. Anything that would go below fit stops at fit; anything
  above 8 stops at 8.
- **Zoom.** Over the scene (the slide or the empty page around it):
  - a vertical mouse wheel zooms about the pointer: the point of the slide
    under the cursor stays under the cursor. The step is proportional to the
    wheel's `deltaY` (factor `exp(-deltaY * 0.002)`, one 100 px notch is
    about 18%), so a smooth wheel or trackpad zooms smoothly;
  - a trackpad pinch (a wheel event with `ctrlKey`) zooms the same way, at a
    faster rate (`exp(-deltaY * 0.01)`) because pinch deltas are small. It
    zooms the slide, never the browser page;
  - `+` (or `=`) and `-` zoom by 1.25x about the centre of the free scene,
    when no text slot, input or menu has the focus and no modifier is held.
- **Pan: Shift is the pan mode.** While zoomed beyond fit:
  - holding Shift over the scene turns the cursor into a grab hand
    (`grab`); a left-button drag with Shift held pans the slide, with the
    cursor `grabbing` while it moves. This works in Edit, Comment and View,
    and while Shift is down it takes precedence over region drawing,
    sketching and text selection on the slide;
  - releasing Shift restores the normal cursor and behaviour;
  - **except in text:** while the caret is in a text slot (or any text
    field), Shift keeps extending the text selection; pan mode is suspended
    and no hand is shown until the caret leaves;
  - at fit, Shift does nothing: no hand and no pan, since the whole slide is
    already in view and a hand that moves nothing would be a false promise;
  - extras, not the documented way: a middle-button drag pans, and wheel
    motion with Shift or sideways (`deltaX`) pans.
  The pan is the scene's own scroll position, so it is clamped: the slide may
  be panned only until its edge meets the edge of the free scene where it
  stood at fit, never off-screen; while zoomed it passes under the rail and
  the panel's glass.
- **Back to fit.**
  - a double-click on the empty page around the slide (not on the slide,
    where a double-click selects a word);
  - `0` when no text slot or input has the focus;
  - the zoom chip: a small glass button at the bottom-left of the free scene
    (one gutter right of the rail when it is open, one corner inset from the
    window when it is shut, above the panel's sheet on a narrow window). It
    shows the zoom as a percentage of fit (`200%` is twice fit) in mono
    tabular figures, appears only when the zoom is not fit, and a click
    returns to fit. Its tooltip says "Back to fit (0)".
- **What resets.** The zoom returns to fit, and the pan to none, when the
  current slide changes and whenever the fit itself changes (the window is
  resized, or the rail or panel opens or closes and changes the free scene).
- **Everything follows.** The zoom changes the one scale the slide canvas is
  drawn at, so everything drawn inside the canvas scales and moves with it:
  comment regions and sketch marks, comment pins, the selected-slot outline,
  the overflow outlines, figures and the text caret. Typing into a text slot
  works at any zoom. The new-comment bubble reads the slide's drawn rectangle
  and re-places itself when the slide's size changes and when the scene
  scrolls, so it stays beside its region through zoom and pan.
- **Comment mode at any zoom.** A drag still sets the region and the pen,
  rectangle and arrow draw, at any zoom: pointer positions are converted
  through the slide's screen transform, and stored regions and marks stay in
  slide pt. Shift-drag and middle-drag pan instead of drawing.
- **Measurement.** Overflow line measurement does not change with zoom:
  `measureText` reads `offsetHeight`, `scrollWidth` and `clientWidth` of the
  slot's text and box, which are layout sizes of the unscaled pt canvas, and
  the zoom is a CSS transform on an ancestor (`.folio-slide`), which layout
  sizes ignore.
- **Where it is off.** The print/PDF page, the rail's thumbnails and the
  layout cards draw slides at their own fixed scale and never zoom.

## Never

- A plain wheel that scrolls the page or pans the slide: the plain vertical
  wheel is zoom.
- Zooming below fit, or a zoomed-out slide floating small in the scene.
- Re-laying out the slide at a new size: the canvas is scaled as one piece;
  line breaks never depend on the zoom.
- Regions or marks stored in screen px or in zoomed units.
- Zoom on the print page or in thumbnails.
- A zoom chip shown at fit.
- Space-drag as the way to pan (proposed first; the user chose Shift).
- Shift taking over a drag while the caret is in a text slot.

## Where it lives

`packages/web/src/editor/Scene.tsx` (the scene as the scroll container, the
chip), `packages/web/src/editor/useZoom.ts` (wheel, drag, keys, the
pointer-anchored zoom), `packages/web/src/editor/zoom.ts` (the pure rules:
clamp, wheel intent, key step).

## Checks

`packages/web/test/zoom.test.ts` (clamping, the wheel mapping, delta
normalisation). `e2e/zoom.mjs` (1440x900, `decks/example-b`): the chip is
absent at fit; a wheel step over a point keeps that point under the pointer
within 2 px and shows the chip; the selected-slot outline and an overflow
outline scale with the slide; the slot's line count is unchanged; `0` and
the chip return to fit; a region dragged in comment mode at 2x stores the
same pt box as at fit; holding Shift while zoomed shows `grab`, and a Shift
left-drag pans by the drag and draws no region; with the caret in a text slot
Shift shows no hand and a Shift-click does not pan; zoom resets on the next
slide.
