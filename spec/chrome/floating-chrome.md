# Chrome: floating buttons, the mode selector, the page number

## Demand

- "edit folio deck so that 1. all buttons are like the bottom tool bar, they float on top of the desk, thus dont take space. the deck size however, default zoom to a state that do not overlap the buttons. 2. the edit, view, review state becomes a selector which put in right panel. 3. to the lefr side of the deck, outside the page, add a rather large number as page. the copy button, instead of just copy the deck name, also copy the currently viewing page." *(user, 2026-12-13)*
- "also right panel, move the tab on the bottom to the top, beneath the top row buttons, and thus the comment input bar in right panel goes bottom" *(user, 2026-12-13)*
- "also the comment tool always triggers the right panel. dont, so that I can use comments quietly. laos, comment tool diabled when I post 1 comment. dont, so that I can post multiple comemnts consecutively" *(user, 2026-12-13)*
- "also, only when I zoom off the page I can get multiple page scroll. no, make it default multiple page scroll" *(user, 2026-12-13)*
- "right panel, when opened, layout is ugly." / "also the scroll bar is overlapping with buttons to the right" *(user, 2026-12-13)*: the glass pill over the open panel's header overlapped the tab bar and stood off the mode selector's line; the page column's scrollbar ran under the top-right pill.

## Behaviour

- **Every button floats in a glass pill**, the sketch toolbar's own material (`glass rounded-control bg-sunken p-0.5`, `FLOAT_PILL` in `chrome.tsx`): the top-left pill holds the rail toggle, Home and Copy; the top-right pill holds Download, the inbox, the theme switch, a divider and the panel toggle. Each pill stays at its corner (`--corner-x`) whether its pane is open or shut, so opening a pane still moves no button (`style.md`); with a pane shut the pill floats over the scene in its glass, with it open it lays its buttons straight on the pane's header, with no glass of its own (`ON_PANE`), so the header reads as one line. The top-right pill is shown whole when the panel is shut (it used to show the toggle alone). The text tools and the zoom chip stand one gutter right of the top-left pill, or of the open rail.
- **The slide at 100% clears every floating button.** The scene's padding keeps the top row (`TOP_ROW`), the sketch toolbar at the foot (`BOTTOM_ROW`, new) and the page number (`PAGE_NUMBER_ROOM`) free, so the fitted slide never sits under a button; zoomed or scrolled, the slides pass under the pills like the content of any floating toolbar.
- **The mode is a selector in the panel's header**: a borderless control on the left of the header row (icon, name, chevron), the buttons' height and on their centre line, the header ending one `--panel-header-pad` above the tab bar, opening a menu of Edit, View and Review, each with one line on what it does. It replaces the Edit / View / Review segmented switch of the top row (*superseded*: `style.md`, "The mode pill stands at the top..."). Interpretation (Claude, 2026-12-13): a dropdown rather than a segmented control, since "selector"; it sits in the header row the floating pill leaves free, so it costs no extra row.
- **The panel's tabs stand at the top**, beneath the header row, and each tab's body runs below them; the Comments tab's input bar ("New comment on this slide") is pinned to the panel's foot, sticky over the list, with the open issues above it (*superseded*: tabs at the foot, input bar first in the tab).
- **The page number**: left of each slide, outside the page, the slide's position in the deck in 36 px mono, faint ink, top-aligned with the slide; drawn by the editor (`PageNumber.tsx`), never part of the slide, so it does not zoom, print or export.
- **Copy deck and page** (was "Copy deck id"): copies the deck's folder relative to the workspace root, then the page in view by position and slide id: `decks/example page 2 (s002)`. The notice names what was copied.
- **Comment tools are quiet and stay chosen.** Choosing a comment tool no longer opens the panel or switches it to the Comments tab (*superseded*: `spec/comments/region-comments.md`, "Choosing a comment tool opens the Comments tab"). Sending a comment, or discarding its draft, keeps the tool chosen, so the next drag starts the next comment; V, or Esc with no draft open, returns to Cursor. Selecting an existing comment still opens it in the panel.
- **Pages scroll by default.** At 100% the scene shows the deck as the scrolling column of pages (`spec/chrome/zoom.md`), each slide at fit size, the current one live; zooming above 100% shows the single slide with its pan; below 100% the column shrinks as before. The column scrolls through the scene's top and bottom padding, under the floating pills, and a slide brought into view rests inside it. It draws no scrollbar, which would run under the top-right pill; the wheel, the keys, the rail and the page numbers move and place it.

## Never

- A pane header row given up to buttons that could float: the panel's header row carries the mode selector, the rail's only spaces the thumbnails from the toggle pill.
- A fitted slide under a floating button.
- A glass pill stacked on an open pane's glass, or a scrollbar under a pill.
- The panel opening, or switching tab, because a comment tool was chosen.
- A comment tool dropping back to Cursor after one comment is sent.
- One slide alone at 100%, with the other pages reachable only by zooming out.

## Where it lives

`packages/web/src/editor/chrome.tsx` (`FLOAT_PILL`, the top-left pill, `TopRow`, `ModeSelect`, `deckPageText`), `packages/web/src/editor/Panel.tsx` (the top-right pill, the header with the selector, tabs at the top), `packages/web/src/editor/PageNumber.tsx`, `packages/web/src/editor/Scene.tsx` (paddings, the column at 100%), `packages/web/src/editor/ColumnScene.tsx` (page numbers, scrolling through the padding), `packages/web/src/editor/useZoom.ts` and `zoom.ts` (100% belongs to the column), `packages/web/src/comments/CommentsTab.tsx` (input at the foot), `packages/web/src/comments/useComments.ts` (the tool survives a send), `packages/web/src/extensions.tsx` (no panel switch for a tool), `packages/web/src/styles.css` (`.corner-row`, `--right-pill-w`).

## Checks

Not run (browser checks run off the login node). Updated: `e2e/chrome-toggles.mjs` (Copy deck and page, its clipboard text), `e2e/inbox.mjs` and `e2e/comment-toolbar.mjs` (the mode read from the selector's `data-mode`). Still to update: `e2e/chrome-toggles.mjs`'s header-row geometry and `e2e/zoom.mjs`'s single-slide checks at 100%, which now meet the column.
