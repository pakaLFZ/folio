import { describe, expect, it } from "vitest";
import { clampAxis, clampZoom, keyZoom, MAX_ZOOM, MIN_ZOOM, panBound, STEP, wheelIntent, wheelPixels, ZERO_ACCUM, type WheelAccum } from "../src/editor/zoom";

const wheel = (deltaX: number, deltaY: number, more: Partial<{ deltaMode: number; ctrlKey: boolean; shiftKey: boolean }> = {}) => ({ deltaX, deltaY, deltaMode: 0, ctrlKey: false, shiftKey: false, ...more });

describe("zoom rules", () => {
  it("never goes below a quarter of fit or above the maximum", () => {
    expect(clampZoom(0.1)).toBe(MIN_ZOOM);
    expect(clampZoom(0.4)).toBe(0.4);
    expect(clampZoom(3)).toBe(3);
    expect(clampZoom(100)).toBe(MAX_ZOOM);
  });

  it("steps by a fixed factor regardless of a mouse notch's size", () => {
    const small = wheelIntent(wheel(0, -10), 800, ZERO_ACCUM);
    const large = wheelIntent(wheel(0, -100), 800, ZERO_ACCUM);
    expect("steps" in small && "steps" in large).toBe(true);
    if ("steps" in small && "steps" in large) {
      expect(small.steps).toBe(0);
      expect(large.steps).toBe(2);
    }
    const out = wheelIntent(wheel(0, 100), 800, ZERO_ACCUM);
    expect("steps" in out && out.steps < 0).toBe(true);
  });

  it("a discrete (non-pixel) wheel notch is always exactly one step", () => {
    const tiny = wheelIntent(wheel(0, -3, { deltaMode: 1 }), 800, ZERO_ACCUM);
    const huge = wheelIntent(wheel(0, -10, { deltaMode: 1 }), 800, ZERO_ACCUM);
    expect("steps" in tiny && tiny.steps === 1).toBe(true);
    expect("steps" in huge && huge.steps === 1).toBe(true);
  });

  it("accumulates small trackpad deltas and spends a step every fixed amount, never more at once", () => {
    let acc: WheelAccum = ZERO_ACCUM;
    let steps = 0;
    for (let i = 0; i < 9; i++) {
      const intent = wheelIntent(wheel(0, -10), 800, acc);
      if ("steps" in intent) {
        expect(Math.abs(intent.steps)).toBeLessThanOrEqual(1);
        steps += intent.steps;
        acc = intent.acc;
      }
    }
    expect(steps).toBe(1);
  });

  it("a fast flick (many deltas in a burst) steps no further than the same total distance spread out", () => {
    const total = -300;
    const burst = wheelIntent(wheel(0, total), 800, ZERO_ACCUM);
    let acc: WheelAccum = ZERO_ACCUM;
    let spread = 0;
    for (let i = 0; i < 30; i++) {
      const intent = wheelIntent(wheel(0, total / 30), 800, acc);
      if ("steps" in intent) {
        spread += intent.steps;
        acc = intent.acc;
      }
    }
    expect("steps" in burst && burst.steps).toBe(spread);
  });

  it("pinch accumulates against its own, smaller threshold", () => {
    const pinch = wheelIntent(wheel(0, -10, { ctrlKey: true }), 800, ZERO_ACCUM);
    const plain = wheelIntent(wheel(0, -10), 800, ZERO_ACCUM);
    expect("steps" in pinch && "steps" in plain && pinch.steps > plain.steps).toBe(true);
  });

  it("pans with Shift on both axes, and sideways without it", () => {
    expect(wheelIntent(wheel(5, 40, { shiftKey: true }), 800, ZERO_ACCUM)).toEqual({ pan: [5, 40] });
    expect(wheelIntent(wheel(30, 4), 800, ZERO_ACCUM)).toEqual({ pan: [30, 0] });
  });

  it("reads line and page deltas as px", () => {
    expect(wheelPixels(wheel(0, 3, { deltaMode: 1 }), 800)).toEqual([0, 48]);
    expect(wheelPixels(wheel(0, 1, { deltaMode: 2 }), 800)).toEqual([0, 800]);
  });

  it("maps the zoom keys to the same fixed step", () => {
    expect(keyZoom("+")).toBe(STEP);
    expect(keyZoom("=")).toBe(STEP);
    expect(keyZoom("-")).toBe(1 / STEP);
    expect(keyZoom("0")).toBe(0);
    expect(keyZoom("a")).toBeNull();
  });

  it("bounds the pan so 48px (or 10% of the slide) stays visible", () => {
    expect(panBound(500, 2000)).toBe((500 + 2000) / 2 - 200); // 10% of 2000 (200px) is the larger floor
    expect(panBound(500, 100)).toBe((500 + 100) / 2 - 48); // 48px floor wins over 10% of 100 (10px)
    expect(panBound(10, 20)).toBe(0); // a bound never goes negative, even for a tiny slide
  });

  it("clamps a value to within the bound on either side", () => {
    expect(clampAxis(500, 200)).toBe(200);
    expect(clampAxis(-500, 200)).toBe(-200);
    expect(clampAxis(50, 200)).toBe(50);
    expect(clampAxis(5, 0)).toBe(0);
  });
});
