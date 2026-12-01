import { describe, expect, it } from "vitest";
import { slideShares } from "../src/pptx.js";

describe("slideShares", () => {
  it("splits slides into runs in deck order, as even as can be", () => {
    expect(slideShares([1, 2, 3, 4, 5, 6, 7, 8, 9], 4)).toEqual([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
    expect(slideShares([1, 2, 3, 4, 5, 6, 7, 8], 4)).toEqual([[1, 2], [3, 4], [5, 6], [7, 8]]);
  });
  it("never makes more runs than slides, and none for no slides", () => {
    expect(slideShares([1, 2], 4)).toEqual([[1], [2]]);
    expect(slideShares([], 4)).toEqual([]);
  });
});
