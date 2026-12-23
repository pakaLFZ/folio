import { describe, expect, it } from "vitest";
import { coverText, placeText, type Box, type ComponentSnapshot } from "../src/index.js";

const canvas = { w: 960, h: 540 };
const whole: Box = [0, 0, 960, 540];
const slots = {
  title: { box: [26, 20, 900, 40] as Box },
  "text:a": { box: [26, 110, 440, 400] as Box, empty: true },
  "fig:a": { box: [494, 110, 440, 200] as Box },
};
const at = (region: Box, point?: [number, number], components: ComponentSnapshot[] = []) => ({ region, marks: [], components, ...(point ? { point } : {}) });

describe("where a comment is, in words", () => {
  it("a box on blank space: its numbers, the part of the slide, and what is nearest on which side", () => {
    expect(placeText(at([600, 380, 180, 80]), canvas, slots)).toBe("box x 600 to 780, y 380 to 460 pt on a 960 x 540 slide, lower right; on blank space; nearest: fig:a 70 pt above it, text:a 134 pt left of it");
  });

  it("a point on blank space, though its region is the whole slide", () => {
    expect(placeText(at(whole, [480, 85]), canvas, slots)).toBe("point x 480, y 85 pt on a 960 x 540 slide, upper centre; on blank space; nearest: title 25 pt above it, text:a 25 pt below it, fig:a 25 pt below it");
  });

  it("over slots: which, where they are and which hold nothing", () => {
    expect(placeText(at([400, 200, 200, 50]), canvas, slots)).toBe("box x 400 to 600, y 200 to 250 pt on a 960 x 540 slide, middle centre".replace("middle centre", "centre") + "; over text:a (empty, x 26 to 466, y 110 to 510), fig:a (x 494 to 934, y 110 to 310)");
  });

  it("a slot chosen by pointing into it: where in it, too", () => {
    expect(placeText(at([26, 110, 440, 400], [300, 480]), canvas, { "text:a": slots["text:a"] })).toBe("box x 26 to 466, y 110 to 510 pt on a 960 x 540 slide, middle left; pointed at x 300, y 480; over text:a (empty, x 26 to 466, y 110 to 510)");
  });

  it("nothing pointed at is the whole slide; an unreadable slide still gives the numbers", () => {
    expect(placeText(at(whole), canvas, slots)).toBe("the whole slide (960 x 540 pt)");
    expect(placeText(at([10.4, 20.6, 30, 30]), canvas)).toBe("box x 10 to 40, y 21 to 51 pt on a 960 x 540 slide, upper left");
  });

  it("a list names the slots, or the blank space, or the whole slide", () => {
    expect([coverText(at([0, 0, 10, 10], undefined, [{ slot: "title", role: "title" }])), coverText(at([600, 380, 180, 80])), coverText(at(whole, [480, 85])), coverText(at(whole))]).toEqual(["title", "blank space, lower right, x 600 to 780, y 380 to 460 pt", "blank space, upper centre, x 480, y 85 pt", "whole slide"]);
  });
});
