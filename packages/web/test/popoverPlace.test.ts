import { describe, expect, it } from "vitest";
import { placePopover, placeToolPopover, type ViewBox } from "../src/editor/popoverPlace";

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
    expect(placePopover(box(1350, 400, 60, 60), panel, viewport).side).toBe("left");
    expect(placePopover(box(10, 400, 60, 60), panel, viewport).side).toBe("right");
    expect(placePopover(box(700, 10, 60, 60), panel, viewport).side).toBe("bottom");
    expect(placePopover(box(700, 840, 60, 60), panel, viewport).side).toBe("top");
  });

  it("does not move the anchor or change its size (no layout shift)", () => {
    const anchor = box(300, 250, 200, 150);
    placePopover(anchor, panel, viewport);
    expect(anchor).toEqual(box(300, 250, 200, 150));
  });
});

describe("placeToolPopover", () => {
  it("sits above the button and centred on it when nothing is selected", () => {
    const anchor = box(320, 840, 36, 36);
    const placed = placeToolPopover(anchor, null, panel, viewport);
    expect(placed.side).toBe("top");
    expect(placed.top + panel.height).toBeLessThanOrEqual(anchor.y);
    expect(placed.left + panel.width / 2).toBeCloseTo(anchor.x + anchor.width / 2, 5);
  });

  it("never covers the button or the selected element", () => {
    const anchor = box(320, 840, 36, 36);
    for (const selected of [box(300, 300, 200, 120), box(320, 500, 224, 200), box(40, 840, 40, 40)]) {
      const placed = placeToolPopover(anchor, selected, panel, viewport);
      const p = box(placed.left, placed.top, panel.width, panel.height);
      expect(disjoint(p, anchor)).toBe(true);
      expect(disjoint(p, selected)).toBe(true);
    }
  });

  it("keeps the panel inside the viewport", () => {
    const placed = placeToolPopover(box(4, 4, 36, 36), box(10, 10, 40, 40), panel, viewport);
    const p = box(placed.left, placed.top, panel.width, panel.height);
    expect(p.x).toBeGreaterThanOrEqual(12);
    expect(p.y).toBeGreaterThanOrEqual(12);
    expect(p.x + p.width).toBeLessThanOrEqual(viewport.width - 12);
    expect(p.y + p.height).toBeLessThanOrEqual(viewport.height - 12);
  });
});
