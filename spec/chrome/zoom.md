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
- "ur zoom's step is too large, also make it more smooth (without
  acceleration or momentum to make it accurate), and it does not have zoom
  down mode, add it" *(user, 2026-10-12)*. Read as: shrink the step to about
  5%, make every step a fixed size regardless of how fast or far the wheel
  moved (no scaling with speed, no coasting after the wheel stops), and let
  zoom go below fit.
- "right click drag is drag page" *(user, 2026-10-12)*. Read as: a right-button
  drag pans the slide, the same as Shift-drag, without needing Shift held.
- "should right-click on the slide stop opening the browser's own menu, so
  right-drag panning works?" / "yes pls" *(user, 2026-10-13)*. Read as: the
  scene always suppresses the browser's own context menu, on a plain
  right-click as well as a right-drag — see the superseded lines below, and
  **Never**, for why "only when the press moved" could not work.
- Screenshot at 134%: the slide is wider than the scene and cut off at the
  right, but fits vertically. "e.g. in this case right click I can only move
  it left and right. no I want freedom to move any direction I want."
  *(user, 2026-10-12)*. Read as: panning (Shift-drag, right-drag, middle-drag,
  Shift/sideways wheel) must move the slide freely in both x and y at any zoom
  at or above fit, including the axis the slide already fits inside the scene
  — not only the axis that overflows.
- "make zoom indicator auto hide (with fade animation) and move it next to
  the top view mode button group" *(user, 2026-10-12)*. Read as: the chip
  moves from the scene's bottom-left to the top row, one gutter right of the
  Edit/View switch, on the switch's own centre line and at its height; it
  appears while zooming and for about 1.5 s after the last change, or while
  the row is hovered, then fades out over about 200 ms (no fade under
  `prefers-reduced-motion`); it is still clickable while visible, and at fit
  it never shows.

## Behaviour

- **Fit is the usual floor, not the limit.** The slide opens at fit: as large
  as the space between the rail and the panel allows, as before. The zoom is
  a factor over fit, from 0.25 (a quarter of fit) to 8. Below 0.25 stops at
  0.25; above 8 stops at 8. Below fit, the slide is smaller than the free
  scene and sits centred in it, as it does at fit; panning does nothing
  there, since the whole slide is already visible with room to spare. At fit
  itself, panning is free, in either direction, on either axis — fit is not
  singled out as a second no-pan level, since the user asked for "freedom to
  move any direction" and fit is the zoom level people spend the most time
  nudged around at.
- **Zoom.** Over the scene (the slide or the empty page around it), every
  step is the same fixed factor (`STEP = 1.05`, about 5%), never scaled by
  the speed or size of the wheel delta:
  - a mouse notch (a wheel event reported in lines or pages, `deltaMode !==
    0`) is one step outright, regardless of its magnitude;
  - a trackpad's continuous pixel deltas (`deltaMode === 0`) are accumulated
    and a step is spent every 50 px of accumulated `deltaY`, so a fast flick
    steps no further than the same distance scrolled slowly — no coasting
    once the wheel stops, no jump from a quick flick;
  - a trackpad pinch (a wheel event with `ctrlKey`) accumulates the same way
    against its own, smaller threshold (10 px), because pinch deltas are an
    order of magnitude smaller. It zooms the slide, never the browser page;
  - each step is applied at once, with no easing animation;
  - `+` (or `=`) and `-` zoom by the same `STEP` (1.05x in, 1/1.05x out)
    about the centre of the free scene, when no text slot, input or menu has
    the focus and no modifier is held; two presses are two steps.
- **Pan: Shift is the pan mode, and it is free in every direction.** At fit or
  beyond:
  - holding Shift over the scene turns the cursor into a grab hand
    (`grab`); a left-button drag with Shift held pans the slide, with the
    cursor `grabbing` while it moves. This works in Edit, Comment and View,
    and while Shift is down it takes precedence over region drawing,
    sketching and text selection on the slide;
  - releasing Shift restores the normal cursor and behaviour;
  - **except in text:** while the caret is in a text slot (or any text
    field), Shift keeps extending the text selection; pan mode is suspended
    and no hand is shown until the caret leaves;
  - below fit, Shift does nothing: no hand and no pan, since the whole slide
    already fits with room to spare, and a hand that moves nothing would be a
    false promise;
  - a right-button drag pans the slide the same way, with no Shift needed: the
    cursor is `grabbing` while it moves, the same clamping applies, and it
    works starting over a text slot too, without moving the caret or the
    selection. It does nothing below fit, matching Shift. The scene always
    calls `preventDefault` on `contextmenu` for a press inside it, so the
    browser's own menu never opens there, on a plain right-click or a
    right-drag alike (*superseded 2026-10-13: "If the right-button press
    moved more than about 4 px before release, the following browser context
    menu is suppressed for that press; a plain right-click with no movement
    opens the menu as before" — see **Never**). This applies only to a press
    inside the scene/slide area — the rail's own right-click menu, outside
    the scene, is unaffected;
  - extras, not the documented way: a middle-button drag pans, and wheel
    motion with Shift or sideways (`deltaX`) pans.
  - **the pan moves freely in both x and y, on whichever axis the drag or
    wheel asks for it, even the axis the slide already fits inside the
    scene** — a drag or wheel component is never dropped just because that
    axis has no overflow at the current zoom. The pan is not the scene's
    native scroll (whose range is only as wide as the overflow, which is why
    a slide that fits vertically used to move only left and right); it is a
    2D offset `useZoom` owns and renders as its own CSS translate on the
    sheet, so it can move the slide in a direction the scene itself has no
    scrollable room for.
  - **the bound is loose, not the scene's edge.** The offset is clamped per
    axis so at least 48 px of the slide, or a tenth of that axis's own size
    (whichever is larger), stays inside the free scene; past that the slide
    may be panned under the rail and the panel's glass, and mostly out of
    view, but never dragged entirely off-screen. (`panBound` /
    `clampAxis` in `zoom.ts`.)
- **Back to fit.**
  - a double-click on the empty page around the slide (not on the slide,
    where a double-click selects a word);
  - `0` when no text slot or input has the focus;
  - the zoom chip: a small glass button at the bottom-left of the free scene
    (one gutter right of the rail when it is open, one corner inset from the
    window when it is shut, above the panel's sheet on a narrow window). It
    shows the zoom as a percentage of fit (`200%` is twice fit, `40%` is
    smaller than fit) in mono tabular figures, appears whenever the zoom is
    not exactly fit — including below 100% — and a click returns to fit. Its
    tooltip says "Back to fit (0)".
- **What resets.** The zoom returns to fit, and the pan to none, when the
  current slide changes and whenever the fit itself changes (the window is
  resized, or the rail or panel opens or closes and changes the free scene).
- **Everything follows.** The zoom changes the one scale the slide canvas is
  drawn at, so everything drawn inside the canvas scales and moves with it:
  comment regions and sketch marks, comment pins, the selected-slot outline,
  the overflow outlines, figures and the text caret. Typing into a text slot
  works at any zoom. The new-comment bubble reads the slide's drawn rectangle
  and re-places itself when the slide's size changes and when the scene pans
  (the scene dispatches a `scroll` event on every pan change, for the bubble's
  own listener, even though the pan is no longer the scene's native scroll),
  so it stays beside its region through zoom and pan.
- **Comment tools at any zoom.** In Edit, with the Region tool a drag still
  sets the region, and the pen, rectangle and arrow draw, at any zoom
  (*superseded 2026-10-12: "Comment mode at any zoom"; Comment mode merged
  into Edit*): pointer positions are converted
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
- A zoomed-out slide floating off-centre in the scene; it stays centred, like
  at fit.
- Re-laying out the slide at a new size: the canvas is scaled as one piece;
  line breaks never depend on the zoom.
- Acceleration or momentum in zoom: a step's size never grows with how fast
  or how far the wheel moved, and nothing keeps moving once the wheel stops.
- Regions or marks stored in screen px or in zoomed units.
- Zoom on the print page or in thumbnails.
- A zoom chip shown at fit.
- A zoom chip that stays glued to the scene corner instead of the top row, or
  one that sits off the mode switch's centre line.
- Space-drag as the way to pan (proposed first; the user chose Shift).
- Shift taking over a drag while the caret is in a text slot.
- Pan locked to the axis that overflows: a drag or wheel pan moves the slide
  on both x and y together, never only the axis the current zoom happens to
  push past the scene's own edge on.
- Suppressing the context menu only when the right-button press moved more
  than 4 px, and letting a plain right-click open it (the original rule,
  *superseded 2026-10-13*): Chromium on Linux and macOS fires `contextmenu`
  on the right-button press itself, before any movement is known, so a
  press-then-check never gets the chance to tell a click from a drag — the
  native menu already opened and blocked the pan. The scene now suppresses
  `contextmenu` unconditionally.

## Where it lives

`packages/web/src/editor/Scene.tsx` (the free scene and the slide's translate;
it lifts the zoom value and reset up to its `onZoom` prop instead of drawing
the chip itself), `packages/web/src/editor/chrome.tsx` (the chip, beside the
mode switch, with its own show/hover/linger/fade state),
`packages/web/src/editor/DeckEditor.tsx` (holds the lifted zoom state),
`packages/web/src/editor/useZoom.ts` (wheel, drag, keys, the pointer-anchored
zoom, the 2D pan offset and its clamp), `packages/web/src/editor/zoom.ts` (the
pure rules: clamp, wheel intent, key step, the pan bound).

## Checks

`packages/web/test/zoom.test.ts` (clamping to 0.25-8, the fixed-step wheel
mapping including a discrete mouse notch, trackpad accumulation and a fast
flick stepping no further than the same distance spread out, pinch's own
threshold, delta normalisation, the pan bound's 48px/10% floor and its clamp).
`e2e/zoom.mjs` (1440x900, `decks/example-b`):
the chip is absent at fit; a wheel step over a point keeps that point under
the pointer within 2 px and shows the chip; the selected-slot outline and an
overflow outline scale with the slide; the slot's line count is unchanged;
`0` and the chip return to fit; zooming out below fit keeps shrinking the
slide, the chip shows a percentage below 100%, the slide stays centred, and
it stops at a quarter of fit; panning does nothing while zoomed out below
fit; a region dragged with the Region tool at 2x stores the same pt box as at
fit; holding Shift while zoomed shows `grab`, and a Shift left-drag pans by
the drag and draws no region; with the caret in a text slot Shift shows no
hand and a Shift-click does not pan; a right-drag pans the same way with
`grabbing` while it moves, draws no region and moves the slide in both x and
y, and neither it nor a plain, unmoved right-click ever opens the browser's
own context menu; a right-drag still moves the slide vertically after zooming to a
level that overflows the scene's width but still fits its height (the one the
user's screenshot showed stuck); zoom resets on the next slide.
`e2e/chrome-toggles.mjs` also checks the chip's new position: hidden (opacity
0) at fit, shown (opacity 1) on the mode switch's centre line right after a
wheel zoom, and hidden again after the linger delay.
