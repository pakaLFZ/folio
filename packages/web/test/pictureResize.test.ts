import { applySlidePatch, loadPack, makeSlideSpec, slideLayout, slideWriteRefusal, type Pack, type SlideSpec } from "@folio/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resizedBox } from "../src/editor/shapeDrag";
import { resized, type Shape } from "../src/editor/shapeModel";
import { allItems, boxOps, resetRatioOps } from "../src/editor/slotBoxes";
import { imageFigureOps } from "../src/editor/imageFigure";

const loaded = loadPack(JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8")));
if (!loaded.ok) throw new Error("pack");
const pack: Pack = loaded.pack;
const patched = (spec: SlideSpec, ops: Parameters<typeof applySlidePatch>[1]) => {
  const next = applySlidePatch(spec, ops);
  if (!next.ok) throw new Error(next.reason ?? "patch");
  return next.spec;
};
const slotOf = (spec: SlideSpec, name: string) => slideLayout(pack, spec.elements[spec.root]!.type, spec.elements[spec.root]!.props)!.slots[name]!;
const picture = (fill: boolean, ratio: number | null = null): Shape => ({ name: "fig:a", box: [100, 100, 200, 100], content: { kind: "rect" }, picture: { fill, ratio } });

describe("resizing a picture, as in PowerPoint", () => {
  it("a side handle deforms it: only that side moves", () => {
    expect(resizedBox(picture(true), "e", [400, 150], false).box).toEqual([100, 100, 300, 100]);
    expect(resizedBox(picture(true), "s", [200, 300], false).box).toEqual([100, 100, 200, 200]);
  });
  it("a corner keeps the box's ratio once stretched, and Shift deforms", () => {
    expect(resizedBox(picture(true), "se", [500, 150], false).box).toEqual([100, 100, 400, 200]);
    expect(resizedBox(picture(true), "nw", [0, 90], false).box).toEqual([0, 50, 300, 150]);
    expect(resizedBox(picture(true), "se", [500, 150], true).box).toEqual([100, 100, 400, 50]);
  });
  it("a corner keeps the image's own ratio while the picture is still drawn whole", () => {
    expect(resizedBox(picture(false, 1), "se", [400, 150], false).box).toEqual([100, 100, 300, 300]);
    expect(resizedBox(picture(false, null), "se", [500, 150], false).box).toEqual([100, 100, 400, 200]);
  });
  it("marks the result to be stored stretched; shapes keep Shift for the ratio and are never marked", () => {
    expect(resizedBox(picture(false, 2), "e", [400, 150], false).fill).toBe(true);
    const shape: Shape = { name: "shape:a", box: [100, 100, 200, 100], content: { kind: "rect" } };
    expect(resizedBox(shape, "se", [500, 150], false)).toEqual(resized(shape, "se", [500, 150], false));
    expect(resizedBox(shape, "se", [500, 150], true).box).toEqual([100, 100, 400, 200]);
    expect(resizedBox(shape, "se", [500, 150], true).fill).toBeUndefined();
  });
});

describe("storing a resized picture", () => {
  const slide = makeSlideSpec("plot-note", { title: "A plot", "fig:a": "plot.png" });
  it("only figures holding a plain image are pictures", () => {
    const items = allItems(pack, slide, () => null, () => 1.5);
    expect(items.find((s) => s.name === "fig:a")?.picture).toEqual({ fill: false, ratio: 1.5 });
    expect(items.find((s) => s.name === "title")?.picture).toBeUndefined();
    const hooked = makeSlideSpec("plot-note", { title: "A plot", "fig:a": { series: [] } });
    expect(allItems(pack, hooked).find((s) => s.name === "fig:a")?.picture).toBeUndefined();
  });
  it("writes fit fill with the box in one write, accepted by the pack; a move leaves fit alone", () => {
    const item = allItems(pack, slide, () => null, () => 2).find((s) => s.name === "fig:a")!;
    const after = patched(slide, boxOps(pack, slide, resizedBox(item, "e", [item.box[0] + item.box[2] + 50, item.box[1]], false)));
    expect(slotOf(after, "fig:a").fit).toBe("fill");
    expect(slotOf(after, "fig:a").box[2]).toBe(item.box[2] + 50);
    expect(slideWriteRefusal(pack, {}, slide, after)).toBeNull();
    const moved = patched(slide, boxOps(pack, slide, { ...item, box: [0, 0, item.box[2], item.box[3]] }));
    expect(slotOf(moved, "fig:a").fit).toBeUndefined();
  });
  it("reset aspect ratio keeps left, top and width and sets the height from the image", () => {
    const stretched = patched(slide, [{ op: "add", path: "/elements/s/props/overrides", value: { slots: { "fig:a": { box: [10, 20, 300, 50], fit: "fill" } } } }]);
    const after = patched(stretched, resetRatioOps(pack, stretched, "fig:a", 1.5));
    expect(slotOf(after, "fig:a").box).toEqual([10, 20, 300, 200]);
    expect(slotOf(after, "fig:a").fit).toBe("fill");
  });
  it("a pasted image is created stretched", () => {
    const { ops } = imageFigureOps(pack, slide, "fig/p.png", { w: 40, h: 20 }, null, null);
    expect(slotOf(patched(slide, ops), "fig:b").fit).toBe("fill");
  });
  it("fit is refused on a slot that is not a figure", () => {
    const bad = patched(slide, [{ op: "add", path: "/elements/s/props/overrides", value: { slots: { title: { fit: "fill" } } } }]);
    expect(slideWriteRefusal(pack, {}, slide, bad)).toMatch(/only a figure slot takes fit/);
  });
});
