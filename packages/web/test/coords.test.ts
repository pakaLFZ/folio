import { describe, expect, it } from "vitest";
import { applyAffine, clientToCanvas, invertAffine, unitFor, type Affine2D } from "../src/editor/coords";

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
