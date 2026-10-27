import { describe, expect, it } from "vitest";
import { placePopover, type ViewBox } from "../src/editor/popoverPlace";

const box = (x: number, y: number, width: number, height: number): ViewBox => ({ x, y, width, height });
const panel = { width: 224, height: 200 };
const viewport = { width: 1440, height: 900 };

function disjoint(a: ViewBox, b: ViewBox): boolean {
  return a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
}

describe("placePopover", () => {
  it("keeps the panel inside the viewport", () => {
    const placed = placePopover(box(10, 10, 40, 40), panel, viewport);
    const p = box(placed.left, placed.top, panel.width, panel.height);
    expect(p.x).toBeGreaterThanOrEqual(12);
    expect(p.y).toBeGreaterThanOrEqual(12);
    expect(p.x + p.width).toBeLessThanOrEqual(viewport.width - 12);
    expect(p.y + p.height).toBeLessThanOrEqual(viewport.height - 12);
  });

  it("never covers the anchor", () => {
    for (const anchor of [box(100, 100, 200, 150), box(10, 10, 40, 40), box(1300, 800, 60, 40), box(700, 450, 20, 20)]) {
      const placed = placePopover(anchor, panel, viewport);
      expect(disjoint(box(placed.left, placed.top, panel.width, panel.height), anchor)).toBe(true);
    }
  });

  it("picks the side with the most free room", () => {
    // The anchor hugs the right edge, so the panel must go left.
    expect(placePopover(box(1350, 400, 60, 60), panel, viewport).side).toBe("left");
    // The anchor hugs the left edge, so the panel must go right.
    expect(placePopover(box(10, 400, 60, 60), panel, viewport).side).toBe("right");
    // The anchor hugs the top, so the panel must go below.
    expect(placePopover(box(700, 10, 60, 60), panel, viewport).side).toBe("bottom");
    // The anchor hugs the bottom, so the panel must go above.
    expect(placePopover(box(700, 840, 60, 60), panel, viewport).side).toBe("top");
  });

  it("does not move the anchor or change its size (no layout shift)", () => {
    const anchor = box(300, 250, 200, 150);
    placePopover(anchor, panel, viewport);
    expect(anchor).toEqual(box(300, 250, 200, 150));
  });
});
