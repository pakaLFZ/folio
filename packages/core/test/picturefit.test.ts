import { describe, expect, it } from "vitest";
import { pictureTarget } from "../src/picturefit.js";

describe("pictureTarget", () => {
  it("shrinks a contained picture to three times its drawn size", () => {
    // 5002 x 2988 drawn inside 400 x 300 CSS px: contain scales by 400/5002.
    expect(pictureTarget({ w: 5002, h: 2988 }, { w: 400, h: 300 }, "contain", 3)).toEqual({ w: 1200, h: 717 });
  });
  it("leaves a picture already near its target alone", () => {
    expect(pictureTarget({ w: 1300, h: 900 }, { w: 400, h: 300 }, "contain", 3)).toBeNull();
    expect(pictureTarget({ w: 600, h: 400 }, { w: 400, h: 300 }, "contain", 3)).toBeNull();
  });
  it("keeps cover's crop by scaling on the larger ratio", () => {
    expect(pictureTarget({ w: 4000, h: 1000 }, { w: 200, h: 200 }, "cover", 3)).toEqual({ w: 2400, h: 600 });
  });
  it("stretches a filled picture to the box, never past the original", () => {
    expect(pictureTarget({ w: 3000, h: 3000 }, { w: 300, h: 100 }, "fill", 3)).toEqual({ w: 900, h: 300 });
    expect(pictureTarget({ w: 3000, h: 200 }, { w: 300, h: 100 }, "fill", 3)).toEqual({ w: 900, h: 200 });
  });
  it("never enlarges with scale-down and leaves none alone", () => {
    expect(pictureTarget({ w: 3000, h: 2000 }, { w: 300, h: 200 }, "scale-down", 3)).toEqual({ w: 900, h: 600 });
    expect(pictureTarget({ w: 3000, h: 2000 }, { w: 300, h: 200 }, "none", 3)).toBeNull();
  });
  it("refuses empty sizes", () => {
    expect(pictureTarget({ w: 0, h: 10 }, { w: 300, h: 200 }, "contain", 3)).toBeNull();
    expect(pictureTarget({ w: 3000, h: 2000 }, { w: 0, h: 0 }, "contain", 3)).toBeNull();
  });
});
