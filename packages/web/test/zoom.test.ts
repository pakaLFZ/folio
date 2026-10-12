import { describe, expect, it } from "vitest";
import { clampZoom, keyZoom, MAX_ZOOM, wheelIntent, wheelPixels } from "../src/editor/zoom";

const wheel = (deltaX: number, deltaY: number, more: Partial<{ deltaMode: number; ctrlKey: boolean; shiftKey: boolean }> = {}) => ({ deltaX, deltaY, deltaMode: 0, ctrlKey: false, shiftKey: false, ...more });

describe("zoom rules", () => {
  it("never goes below fit or above the maximum", () => {
    expect(clampZoom(0.4)).toBe(1);
    expect(clampZoom(3)).toBe(3);
    expect(clampZoom(100)).toBe(MAX_ZOOM);
  });

  it("zooms on a plain vertical wheel, in proportion to deltaY", () => {
    const small = wheelIntent(wheel(0, -10), 800);
    const large = wheelIntent(wheel(0, -100), 800);
    expect("zoom" in small && "zoom" in large).toBe(true);
    if ("zoom" in small && "zoom" in large) {
      expect(small.zoom).toBeGreaterThan(1);
      expect(Math.log(large.zoom) / Math.log(small.zoom)).toBeCloseTo(10);
    }
    const out = wheelIntent(wheel(0, 100), 800);
    expect("zoom" in out && out.zoom < 1).toBe(true);
  });

  it("zooms on a pinch, faster than a wheel", () => {
    const pinch = wheelIntent(wheel(0, -10, { ctrlKey: true }), 800);
    const plain = wheelIntent(wheel(0, -10), 800);
    expect("zoom" in pinch && "zoom" in plain && pinch.zoom > plain.zoom).toBe(true);
  });

  it("pans with Shift on both axes, and sideways without it", () => {
    expect(wheelIntent(wheel(5, 40, { shiftKey: true }), 800)).toEqual({ pan: [5, 40] });
    expect(wheelIntent(wheel(30, 4), 800)).toEqual({ pan: [30, 0] });
  });

  it("reads line and page deltas as px", () => {
    expect(wheelPixels(wheel(0, 3, { deltaMode: 1 }), 800)).toEqual([0, 48]);
    expect(wheelPixels(wheel(0, 1, { deltaMode: 2 }), 800)).toEqual([0, 800]);
  });

  it("maps the zoom keys", () => {
    expect(keyZoom("+")).toBe(1.25);
    expect(keyZoom("=")).toBe(1.25);
    expect(keyZoom("-")).toBe(0.8);
    expect(keyZoom("0")).toBe(0);
    expect(keyZoom("a")).toBeNull();
  });
});
