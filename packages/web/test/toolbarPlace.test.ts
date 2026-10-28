import { describe, expect, it } from "vitest";
import { toolbarPlace, type ToolbarRect } from "../src/slide/toolbarPlace";

const rect = (left: number, top: number, width: number, height: number): ToolbarRect => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
});

describe("toolbarPlace", () => {
  it("centres on the widest non-empty rect, skipping a stray zero-width rect first", () => {
    const placed = toolbarPlace([rect(0, 100, 0, 20), rect(500, 100, 100, 20)], 1440);
    expect(placed).toEqual({ x: 550, y: 92, above: true });
  });

  it("returns null when there are no rects", () => {
    expect(toolbarPlace([], 1440)).toBeNull();
  });

  it("returns null when every rect is empty", () => {
    expect(toolbarPlace([rect(10, 10, 0, 20), rect(20, 20, 0, 10)], 1440)).toBeNull();
  });

  it("clamps the anchor horizontally inside the viewport", () => {
    expect(toolbarPlace([rect(-400, 200, 40, 20)], 1440)).toEqual({ x: 360, y: 192, above: true });
    expect(toolbarPlace([rect(2000, 200, 40, 20)], 1440)).toEqual({ x: 1080, y: 192, above: true });
  });

  it("sits above the selection when there is room, below otherwise", () => {
    expect(toolbarPlace([rect(500, 200, 60, 20)], 1440)).toEqual({ x: 530, y: 192, above: true });
    expect(toolbarPlace([rect(500, 40, 60, 20)], 1440)).toEqual({ x: 530, y: 68, above: false });
  });
});
