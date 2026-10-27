/**
 * Where a panel sits beside an anchor box without covering it
 * (spec/slides/drawing.md, "Shapes in the editor"): the side with the most
 * room in the viewport wins, the panel is centred on the anchor's cross axis
 * and clamped inside the viewport, so the selected element or the tool button
 * stays uncovered. Pure geometry: no DOM, no React.
 */

/** A box in viewport px. */
export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The side a panel sits on. */
export type PopoverSide = "top" | "right" | "bottom" | "left";

/** A placed panel: its top-left corner in viewport px and the side it sits on. */
export interface Placement {
  left: number;
  top: number;
  side: PopoverSide;
}

/** The gap between the anchor and the panel. */
const GAP = 10;
/** The panel's minimum clearance from every viewport edge. */
const MARGIN = 12;

/** The panel's top-left for each side, unclamped, centred on the anchor's cross axis. */
function origin(side: PopoverSide, a: ViewBox, p: ViewBox): { left: number; top: number } {
  if (side === "right") return { left: a.x + a.width + GAP, top: a.y + (a.height - p.height) / 2 };
  if (side === "left") return { left: a.x - GAP - p.width, top: a.y + (a.height - p.height) / 2 };
  if (side === "bottom") return { left: a.x + (a.width - p.width) / 2, top: a.y + a.height + GAP };
  return { left: a.x + (a.width - p.width) / 2, top: a.y - GAP - p.height };
}

/** Whether two boxes overlap at all. */
function overlaps(a: ViewBox, b: ViewBox): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Clamp a panel's top-left inside the viewport, leaving `MARGIN`. */
function clampToViewport(left: number, top: number, p: ViewBox, viewport: { width: number; height: number }): ViewBox {
  const x = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, viewport.width - p.width - MARGIN));
  const y = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, viewport.height - p.height - MARGIN));
  return { x, y, width: p.width, height: p.height };
}

/**
 * Place a floating panel beside an anchor box. The panel is never allowed to
 * cover the anchor: every side is tried in order of free room, the panel is
 * clamped inside the viewport (leaving `MARGIN`), and the first side whose
 * clamped box does not touch the anchor wins. When no side fits (a viewport
 * smaller than anchor plus panel), the roomiest side is clamped anyway.
 */
export function placePopover(anchor: ViewBox, panel: { width: number; height: number }, viewport: { width: number; height: number }): Placement {
  const p: ViewBox = { x: 0, y: 0, ...panel };
  const free = {
    right: viewport.width - (anchor.x + anchor.width),
    left: anchor.x,
    bottom: viewport.height - (anchor.y + anchor.height),
    top: anchor.y,
  } as const;
  const order: PopoverSide[] = ["right", "left", "bottom", "top"];
  order.sort((a, b) => free[b] - free[a]);
  for (const side of order) {
    const { left, top } = origin(side, anchor, p);
    const box = clampToViewport(left, top, p, viewport);
    if (!overlaps(box, anchor)) return { left: box.x, top: box.y, side };
  }
  const side = order[0]!;
  const { left, top } = origin(side, anchor, p);
  const box = clampToViewport(left, top, p, viewport);
  return { left: box.x, top: box.y, side };
}

/**
 * Place a tool's options popover beside its button: above the button first
 * (the toolbar's pinned position), then the other sides, and never covering
 * the button or the selected element it edits. The chosen box is clamped
 * inside the viewport; when every side would cover the selection, the above
 * position is kept.
 */
export function placeToolPopover(anchor: ViewBox, avoid: ViewBox | null, panel: { width: number; height: number }, viewport: { width: number; height: number }): Placement {
  const p: ViewBox = { x: 0, y: 0, ...panel };
  const order: PopoverSide[] = ["top", "right", "left", "bottom"];
  for (const side of order) {
    const { left, top } = origin(side, anchor, p);
    const box = clampToViewport(left, top, p, viewport);
    if (overlaps(box, anchor)) continue;
    if (avoid && overlaps(box, avoid)) continue;
    return { left: box.x, top: box.y, side };
  }
  const { left, top } = origin("top", anchor, p);
  const box = clampToViewport(left, top, p, viewport);
  return { left: box.x, top: box.y, side: "top" };
}
