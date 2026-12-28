# The tools the sibling apps share

folio, canvae and narro share the look of their tools, the second row and the input bar (user, 2026-12-28); each keeps its own tools, in its own order. The shared design and its reasons are kept in the repository adnotae-ui; what it changes in folio is here. Where this file and `region-comments.md` differ, this one holds.

## Asked for

- "we need to have a cursor mode that is default mode. And we need to have a drag and select mode" *(user, 2026-12-28)*
- "if like you draw the square, and then you will have the comment block next to it, and then you can send things. And ... there will be only one comment block no matter how many [squares] or line you have drawn, until that comment block has been written with comment and then [sent]" *(user, 2026-12-28)*
- "when the tool is triggered, I can type whenever I want ... I don't need to drag to even type. The position of the cursor should also be recorded" *(user, 2026-12-28)*
- "I also want the space button to be the escape thing as well. Like if the input bar is empty and I press space, that basically means exiting the thing" *(user, 2026-12-28)*
- "reuse the original comment design. But match the thing. For example, remove the border" *(user, 2026-12-28)*
- "They should have the copy button on the top row" *(user, 2026-12-28)*
- "Check before everything what tools each app originally have. I asked to you unify the theme not to break the features" *(user, 2026-12-28)*

## The tools

- **Order**: Cursor; a divider; the marks of a comment, Region, Pen, Rectangle, Arrow, Undo, Eraser; a divider; what makes content of the slide, Shape and Text box (`CommentToolbar.tsx`). *(Superseded, in 0.2.0 and 0.2.1: Text box stood among the marks and Arrow, Eraser and Undo after them, for one order in three apps.)*
- **The tool in use** has a soft blue ground and a blue icon, the pointer and the pen filled. Its values, and the greys, come from `packages/web/src/shared-window/`, a copy of adnotae-ui's files that is never edited here.
- **Colour and thickness** for the pen, the rectangle and the arrow stand in a row with Send to agent and × (`DrawOptions`): over the tools in the browser, the second row in the desktop app. They are kept on the mark (`colour`, `width` in `packages/core/src/comments.ts`) and drawn in the screenshots too. A mark without them, from before, is drawn in the inverse of what lies under it, as it was.

## The bar

- **Every mark opens it**, not Region alone. *(Superseded: the pen, the rectangle and the arrow drew without a bar until the Cursor was chosen.)*
- **There is one for all marks of a comment.** It stands beside the pointer that drew the first, 16 px right and 14 px below, and moves only when a new mark comes to lie under it (`useStand` in `CommentBubble.tsx`). *(Superseded: it went to the newest mark.)* A press elsewhere leaves marks and bar as they are; they go when they are sent, or when the tool is put down.
- **With Region it stays beside the pointer through the whole drag** and rests where the pointer left the region. *(Superseded: it was out of sight while a button was held, and stood at the region's corner after it.)* Over the chrome it stays at its last place on the pages.
- **Typing** with the pen, the rectangle or the arrow and nothing drawn opens the bar at the pointer, and the letter goes into it (`useFirstLetter` in `cursorBar.ts`). While one of these tools or Region is on, letters choose no other tool.
- **Space** in an empty bar, or with none, puts the tool down and saves nothing, as Esc does; never while an input method composes.
- **Marks and a region can be sent without words**, from the bar or by Send to agent. The Comments tab then shows the mark's icon in the bubble.

## The conversations

- The bubbles and cards have no line round them and stand by their ground. An agent's name stands above its bubble; the browser's own tooltip on a message is gone.

## Copy

- Copy deck and page lights up blue for 0.9 s and keeps its icon. In the desktop app it no longer folds into "...".

Checked by `e2e/shared-tools.mjs`, and `e2e/comment-tools.mjs` for the tools' marks.
