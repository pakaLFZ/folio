import { applySlidePatch, loadPack, makeSlideSpec, slideWriteRefusal, type Pack, type SlideSpec } from "@folio/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { imageBox, imageFigureOps, isFigureSlot } from "../src/editor/imageFigure";

const loaded = loadPack(JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8")));
if (!loaded.ok) throw new Error("pack");
const pack: Pack = loaded.pack;
const canvas = { w: 1000, h: 500 };
const props = (spec: SlideSpec) => spec.elements[spec.root]!.props;
const patched = (spec: SlideSpec, ops: Parameters<typeof applySlidePatch>[1]) => {
  const next = applySlidePatch(spec, ops);
  if (!next.ok) throw new Error("patch");
  return next.spec;
};

describe("the box of a pasted image", () => {
  it("is its own size at 0.75 pt a pixel, centred, when it fits", () => {
    expect(imageBox(canvas, { w: 400, h: 200 }, null)).toEqual([350, 175, 300, 150]);
  });
  it("shrinks to 80% of the slide, keeping its aspect ratio", () => {
    const [, , w, h] = imageBox(canvas, { w: 4000, h: 1000 }, null);
    expect([w, h]).toEqual([800, 200]);
    const [, , tw, th] = imageBox(canvas, { w: 1000, h: 4000 }, null);
    expect([tw, th]).toEqual([100, 400]);
  });
  it("puts its top-left at a point, moved back wholly onto the slide", () => {
    expect(imageBox(canvas, { w: 400, h: 200 }, [100, 50])).toEqual([100, 50, 300, 150]);
    expect(imageBox(canvas, { w: 400, h: 200 }, [900, 480])).toEqual([700, 350, 300, 150]);
  });
  it("takes an image of unknown size as 4:3, filling 80% of the slide's tighter side", () => {
    const [x, y, w, h] = imageBox(canvas, null, null);
    expect([y, w, h]).toEqual([50, 533.3, 400]);
    expect(Math.abs(x - 233.35)).toBeLessThan(0.1);
    expect(imageBox(canvas, { w: 0, h: 0 }, null)[3]).toBe(400);
  });
});

describe("putting a pasted image on a slide", () => {
  const slide = makeSlideSpec("plot-note", { title: "A plot", "fig:a": "plot.svg" });
  it("replaces the picture of a selected figure in one op, its box kept", () => {
    const { name, ops } = imageFigureOps(pack, slide, "fig/pasted-1.png", { w: 10, h: 10 }, "fig:a", null);
    expect(name).toBe("fig:a");
    expect(ops).toHaveLength(1);
    expect(props(patched(slide, ops))["fig:a"]).toBe("fig/pasted-1.png");
  });
  it("adds the next free fig slot with no figure selected (or another kind), real content, accepted by the pack", () => {
    for (const onto of [null, "title"]) {
      const { name, ops } = imageFigureOps(pack, slide, "fig/pasted-1.png", { w: 400, h: 300 }, onto, null);
      const after = patched(slide, ops);
      expect(name).toBe("fig:b");
      expect(props(after)["fig:b"]).toBe("fig/pasted-1.png");
      const slot = (props(after).overrides as { slots: Record<string, { role: string; box: number[]; draft?: boolean }> }).slots["fig:b"]!;
      expect(slot.role).toBe("figure");
      expect(slot.draft).toBeUndefined();
      expect(slot.box.slice(2)).toEqual([300, 225]);
      expect(slideWriteRefusal(pack, {}, slide, after)).toBeNull();
    }
    expect(isFigureSlot(pack, slide, "fig:a")).toBe(true);
    expect(isFigureSlot(pack, slide, "title")).toBe(false);
  });
});
