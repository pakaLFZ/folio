/**
 * The page number the editor draws outside the slide, left of its top edge,
 * large and quiet (spec/chrome/zoom.md, 2026-12-13): the slide's position in
 * the deck, never part of the slide itself, so it is never zoomed, printed or
 * exported. The scene keeps `PAGE_NUMBER_ROOM` px free left of the slide for it.
 */

export const PAGE_NUMBER_ROOM = 64;

/** The number, placed against the left edge of its positioned parent (the sheet). */
export function PageNumber({ page }: { page: number }) {
  return (
    <span data-chrome="page-number" aria-label={`Page ${page}`} className="num pointer-events-none absolute right-[calc(100%+16px)] top-0 select-none text-[36px] font-medium leading-none text-ink-faint">
      {page}
    </span>
  );
}
