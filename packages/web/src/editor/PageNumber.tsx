/**
 * The page number the editor floats left of each slide, outside the page
 * (spec/chrome/floating-chrome.md, 2026-12-13): the slide's position in the
 * deck, never part of the slide, so it is never zoomed, printed or exported,
 * and it takes no room from the scene, so the slide is centred as if it were
 * not there. It sits at the slide's bottom by default and, while the slide's
 * bottom is out of view, stays at the foot of the view inside the slide's own
 * height, following the slide as it scrolls. When the space left of the slide
 * is too narrow for it, it fades out.
 */

const GAP = 16;
const DIGIT_PX = 22;

/** Whether `page` fits in `room` px left of the slide, its gap included. */
export function pageNumberFits(page: number, room: number): boolean {
  return room >= String(page).length * DIGIT_PX + GAP + 4;
}

/**
 * The number, in a column as tall as the slide against the slide's left edge.
 *
 * @param room - the free px between the slide's left edge and the scene's.
 *   It sticks to the foot of the column's padding box, which already stands
 *   clear of the sketch toolbar.
 */
export function PageNumber({ page, room }: { page: number; room: number }) {
  const shown = pageNumberFits(page, room);
  return (
    <div aria-hidden className="pointer-events-none absolute bottom-0 top-0 flex flex-col justify-end" style={{ right: `calc(100% + ${GAP}px)` }}>
      <span data-chrome="page-number" data-shown={shown} className="num sticky select-none text-[36px] font-medium leading-none text-ink-faint transition-opacity duration-200 motion-reduce:transition-none" style={{ bottom: 0, opacity: shown ? 1 : 0 }}>
        {page}
      </span>
    </div>
  );
}
