/**
 * Where the new-comment input bar goes, in screen px: right of the selection's
 * top-right corner, else left, below, above; first within the free scene
 * (between rail, panel, top row and toolbar), then within the window. It
 * never covers the selection.
 */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Side = "right" | "left" | "below" | "above";

export interface Placement {
  side: Side;
  x: number;
  y: number;
}

/** Close enough that the bar reads as attached to its selection. */
export const BUBBLE_GAP = 6;
const SIDES: Side[] = ["right", "left", "below", "above"];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The chrome around the scene, on screen; null for a part that is not drawn. */
export interface Around {
  rail: Rect | null;
  panel: Rect | null;
  tools: Rect | null;
}

/**
 * The scene left free by the rail, the panel, the top row and the sketch
 * toolbar. A shut pane waits off the window's edge and takes nothing; a
 * toolbar in the window's upper half (the desktop app's top row) is not at
 * the scene's foot.
 *
 * @param window - the window's size.
 * @param edge - the margin kept to every side.
 * @param top - the top row's room.
 */
export function freeScene({ rail, panel, tools }: Around, window: { w: number; h: number }, edge: number, top: number): Rect {
  return {
    left: Math.max(0, rail?.right ?? 0) + edge,
    top,
    right: Math.min(window.w, panel?.left ?? window.w) - edge,
    bottom: (tools && tools.top > window.h / 2 ? tools.top : window.h) - edge,
  };
}

/** The bar's corner for one side, kept inside `area` along that side. */
function corner(side: Side, sel: Rect, w: number, h: number, area: Rect): [number, number] {
  const y = clamp(sel.top, area.top, area.bottom - h);
  const x = clamp(sel.right - w, area.left, area.right - w);
  if (side === "right") return [sel.right + BUBBLE_GAP, y];
  if (side === "left") return [sel.left - BUBBLE_GAP - w, y];
  if (side === "below") return [x, sel.bottom + BUBBLE_GAP];
  return [x, sel.top - BUBBLE_GAP - h];
}

/**
 * Place the input bar.
 *
 * @param sel - the selection on screen.
 * @param size - the bar's size.
 * @param areas - bounds to try in order; the last is the fallback.
 * @returns the side and the top-left corner.
 */
export function placeBubble(sel: Rect, size: { w: number; h: number }, areas: Rect[]): Placement {
  const { w, h } = size;
  for (const area of areas) {
    for (const side of SIDES) {
      const [x, y] = corner(side, sel, w, h, area);
      if (x >= area.left && x + w <= area.right && y >= area.top && y + h <= area.bottom) return { side, x, y };
    }
  }
  const area = areas[areas.length - 1]!;
  const [x, y] = corner("below", sel, w, h, area);
  return { side: "below", x, y: Math.min(y, area.bottom - h) };
}

/** The bar beside a cursor: clear of the pointer's own drawing, below and right of it. */
const CURSOR_GAP = { x: 16, y: 14 };
const WINDOW_EDGE = 8;

/**
 * Place the bar next to the pointer, on its other side where the window ends.
 *
 * @param at - the pointer.
 * @param size - the bar's size.
 * @param window - the window's size.
 */
export function besideCursor(at: { x: number; y: number }, { w, h }: { w: number; h: number }, window: { w: number; h: number }): Placement {
  const right = at.x + CURSOR_GAP.x + w <= window.w - WINDOW_EDGE;
  const below = at.y + CURSOR_GAP.y + h <= window.h - WINDOW_EDGE;
  return {
    side: right ? "right" : "left",
    x: Math.max(WINDOW_EDGE, right ? at.x + CURSOR_GAP.x : at.x - CURSOR_GAP.x - w),
    y: Math.max(WINDOW_EDGE, below ? at.y + CURSOR_GAP.y : at.y - CURSOR_GAP.y - h),
  };
}

/**
 * A place in the window as the bar's own `left` and `top`: a host may put the
 * page inside a moved box (the desktop app, below its top row), and then a
 * fixed element counts from that box, not from the window.
 */
export function inItsBox(el: HTMLElement, place: Placement): Placement {
  const r = el.getBoundingClientRect();
  const own = getComputedStyle(el);
  return { ...place, x: place.x - (r.left - parseFloat(own.left)), y: place.y - (r.top - parseFloat(own.top)) };
}
