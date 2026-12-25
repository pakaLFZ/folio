import { describe, expect, it } from "vitest";
import { besideCursor, BUBBLE_GAP, freeScene, placeBubble, type Rect } from "../src/comments/bubblePlace";

const rect = (left: number, top: number, right: number, bottom: number): Rect => ({ left, top, right, bottom });
const window = { w: 1200, h: 800 };
const bar = { w: 320, h: 36 };

describe("freeScene", () => {
  it("ends at open panes and at a toolbar on the scene's foot", () => {
    expect(freeScene({ rail: rect(0, 0, 200, 800), panel: rect(900, 0, 1200, 800), tools: rect(400, 740, 800, 780) }, window, 12, 60)).toEqual(rect(212, 60, 888, 728));
  });
  it("ignores panes shut off the window's edges and a toolbar in the top row", () => {
    expect(freeScene({ rail: rect(-220, 0, -20, 800), panel: rect(1224, 0, 1500, 800), tools: rect(400, 4, 800, 36) }, window, 12, 60)).toEqual(rect(12, 60, 1188, 788));
  });
});

describe("besideCursor", () => {
  it("is right of and below the pointer, on the other side at the window's end", () => {
    expect(besideCursor({ x: 100, y: 200 }, bar, window)).toEqual({ side: "right", x: 116, y: 214 });
    expect(besideCursor({ x: 1190, y: 790 }, bar, window)).toEqual({ side: "left", x: 854, y: 740 });
  });
});

describe("placeBubble", () => {
  const area = freeScene({ rail: null, panel: null, tools: null }, window, 12, 60);
  it("sits a small gap right of the selection's top corner, else on its other sides", () => {
    expect(placeBubble(rect(100, 200, 500, 400), bar, [area])).toEqual({ side: "right", x: 500 + BUBBLE_GAP, y: 200 });
    expect(placeBubble(rect(700, 200, 1100, 400), bar, [area])).toEqual({ side: "left", x: 700 - BUBBLE_GAP - 320, y: 200 });
    expect(placeBubble(rect(100, 200, 1100, 400), bar, [area])).toEqual({ side: "below", x: 780, y: 400 + BUBBLE_GAP });
    expect(placeBubble(rect(100, 200, 1100, 780), bar, [area])).toEqual({ side: "above", x: 780, y: 200 - BUBBLE_GAP - 36 });
    expect(BUBBLE_GAP).toBeLessThanOrEqual(8);
  });
});
