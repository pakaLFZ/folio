import { describe, expect, it } from "vitest";
import { dragSlots, gapAt, gapLanding, homeGap, nearSpan, numberAt, stackCards } from "../src/editor/railGap";

const order = ["s1", "s2", "s3", "s4", "s5"];
const slotsOf = (moving: string[], gap: number) => order.map((id) => dragSlots(order, moving, gap).get(id));

describe("rail gap", () => {
  it("the others close up and one slot opens for the stack, however many slides it carries", () => {
    expect(slotsOf(["s2"], 3)).toEqual([0, 3, 1, 2, 4]);
    expect(slotsOf(["s2", "s4"], 0)).toEqual([1, 0, 2, 0, 3]);
    expect(slotsOf(["s1", "s2"], 3)).toEqual([3, 3, 0, 1, 2]);
  });
  it("one slide's home gap leaves every slide in place", () => {
    expect(homeGap(order, ["s2", "s3"])).toBe(1);
    expect(slotsOf(["s3"], homeGap(order, ["s3"]))).toEqual([0, 1, 2, 3, 4]);
  });
  it("the gap is the slot the stack is over, within the list", () => {
    expect([gapAt(4, 5, 1), gapAt(9, 5, 2), gapAt(-2, 5, 2), gapAt(1, 5, 5)]).toEqual([4, 3, 0, 0]);
  });
  it("numbers read as they would after letting go", () => {
    expect([0, 1, 3, 4].map((slot) => numberAt(slot, 2, 3))).toEqual([1, 2, 6, 7]);
  });
  it("lands in front of the slide after the gap, at the end, or nowhere when nothing would change", () => {
    expect(gapLanding(order, ["s1", "s2"], 1)).toBe("s4");
    expect(gapLanding(order, ["s1", "s2"], 3)).toBe(null);
    expect(gapLanding(order, ["s2", "s3"], 1)).toBe(undefined);
    expect(gapLanding(order, ["s2", "s4"], 1)).toBe("s3");
  });
  it("the stack shows the grabbed slide, then its neighbours in the selection", () => {
    expect(stackCards(["s1", "s2", "s4", "s5"], "s2", 3)).toEqual(["s2", "s4", "s5"]);
    expect(stackCards(["s1", "s2"], "s2", 3)).toEqual(["s2", "s1"]);
  });
  it("near a span within its reach", () => {
    expect([nearSpan(0, 3, 5, 3), nearSpan(9, 3, 5, 3)]).toEqual([true, false]);
  });
});
