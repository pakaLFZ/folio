/** Where the floating character toolbar sits for a selection (pure geometry). */
import { widestRect } from "./measure";

/** The gap between the toolbar and the selection, in viewport px. */
const TOOLBAR_GAP = 8;
/** The least distance below the viewport top at which the toolbar flips above. */
const ABOVE_THRESHOLD = 88;

/** One selection rect in viewport px, as `getClientRects` reports. */
export interface ToolbarRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
}

/** A toolbar anchor: its left/top in viewport px and whether it sits above. */
export interface ToolbarPlace {
  x: number;
  y: number;
  above: boolean;
}

/**
 * Where the floating character toolbar sits for a selection whose client
 * rects are `rects`, inside a viewport `innerWidth` px wide. Pure geometry,
 * no DOM: the widest non-empty rect wins (a stray zero-width rect first, as
 * Safari reports for wrapped text, would otherwise collapse the anchor to a
 * caret-sized box), the toolbar is centred on it and clamped horizontally
 * inside the viewport, and flipped above the selection when there is room,
 * below otherwise.
 */
export function toolbarPlace(rects: readonly ToolbarRect[], innerWidth: number): ToolbarPlace | null {
  const rect = widestRect(rects);
  if (!rect) return null;
  const margin = Math.min(innerWidth / 2, 360);
  const x = Math.max(margin, Math.min(innerWidth - margin, rect.left + rect.width / 2));
  const above = rect.top > ABOVE_THRESHOLD;
  const y = above ? rect.top - TOOLBAR_GAP : rect.bottom + TOOLBAR_GAP;
  return { x, y, above };
}
