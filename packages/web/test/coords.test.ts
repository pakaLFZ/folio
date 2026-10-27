import { describe, expect, it } from "vitest";
import { applyAffine, clientToCanvas, clientToCanvasByRect, invertAffine, unitByRect, unitFor, type Affine2D } from "../src/editor/coords";

// The canvas layers scale uniformly and translate; this is the shape of
// getScreenCTM() for the slide's overlay at a 2x zoom with a pan offset.
const matrix: Affine2D = { a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 };

describe("canvas coordinate math", () => {
  it("inverts and applies an affine matrix", () => {
    expect(applyAffine(matrix, 5, 7)).toEqual([20, 34]);
    const roundTrip = applyAffine(invertAffine(matrix), ...applyAffine(matrix, 5, 7));
    expect(roundTrip[0]).toBeCloseTo(5, 12);
    expect(roundTrip[1]).toBeCloseTo(7, 12);
  });

  it("turns a client px into canvas pt at full precision, not rounded to 0.1 pt", () => {
    // 110 px -> (110-10)/2 = 50 pt exactly.
    expect(clientToCanvas(matrix, 110, 220)).toEqual([50, 100]);
    // Sub-tenth pt must survive: the old Math.round(x*10)/10 lost these.
    expect(clientToCanvas(matrix, 110.05, 220.14)).toEqual([50.025, 100.07]);
    expect(clientToCanvas(matrix, 110.06, 220.04)).toEqual([50.03, 100.02]);
  });

  it("reads one screen px back in pt as the inverse of the screen scale", () => {
    expect(unitFor(matrix)).toBeCloseTo(0.5, 12);
    // A translate never changes the scale.
    expect(unitFor({ ...matrix, e: -1000, f: 42 })).toBeCloseTo(0.5, 12);
    // A zero scale gives 0, never Infinity.
    expect(unitFor({ a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 })).toBe(0);
  });

  it("keeps clientToCanvas and unitFor inverse to each other along x", () => {
    // One screen px in pt is the distance a 1 px move covers in pt.
    const [x0] = clientToCanvas(matrix, 0, 0);
    const [x1] = clientToCanvas(matrix, 1, 0);
    expect(x1 - x0).toBeCloseTo(unitFor(matrix), 12);
  });
});

describe("canvas coordinate math through the layer's rect", () => {
  it("maps a client px to canvas pt through the on-screen rect and viewBox", () => {
    const rect = { left: 20, top: 40, width: 400, height: 200 };
    const vb = { width: 1000, height: 500 };
    // 1 px = 2.5 pt here, so the slide's centre lands at the centre of its viewBox.
    expect(clientToCanvasByRect(rect, vb, 220, 140)).toEqual([500, 250]);
    expect(clientToCanvasByRect(rect, vb, 20, 40)).toEqual([0, 0]);
    expect(clientToCanvasByRect(rect, vb, 420, 240)).toEqual([1000, 500]);
  });

  it("keeps full float precision instead of rounding to a grid", () => {
    const rect = { left: 0, top: 0, width: 3, height: 3 };
    const vb = { width: 10, height: 10 };
    const [x, y] = clientToCanvasByRect(rect, vb, 1, 2);
    expect(x).toBeCloseTo(10 / 3, 12);
    expect(y).toBeCloseTo(20 / 3, 12);
  });

  it("returns the origin when the rect has no size", () => {
    expect(clientToCanvasByRect({ left: 0, top: 0, width: 0, height: 0 }, { width: 10, height: 10 }, 5, 5)).toEqual([0, 0]);
  });
});

describe("unitByRect", () => {
  it("reads one screen px in canvas pt from the rect and viewBox widths", () => {
    // A 400 px-wide rect showing a 1000 pt viewBox: 1 px = 2.5 pt.
    expect(unitByRect(400, 1000)).toBeCloseTo(2.5, 12);
  });
  it("is 0 when the rect has no width", () => {
    expect(unitByRect(0, 1000)).toBe(0);
  });
});
