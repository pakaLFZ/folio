import { applySlidePatch, loadPack, makeSlideSpec, slideWriteRefusal, type Pack, type SlideSpec } from "@folio/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { referenceLine, referenceOps } from "../src/editor/referenceLine";

const loaded = loadPack(JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8")));
if (!loaded.ok) throw new Error("pack");
const pack: Pack = loaded.pack;
const A = "[Evans et al., Sci. Adv. 8, eade1473 (2022)](https://doi.org/10.1126/sciadv.ade1473)";
const B = "[Leo et al., arXiv:2312.07852 (2023)](https://doi.org/10.48550/arxiv.2312.07852)";
const add = (spec: SlideSpec, markup: string) => {
  const { name, ops } = referenceOps(pack, spec, markup);
  const next = applySlidePatch(spec, ops);
  if (!next.ok) throw new Error("patch");
  expect(slideWriteRefusal(pack, {}, spec, next.spec)).toBeNull();
  return { name, spec: next.spec, text: next.spec.elements[next.spec.root]!.props[name] };
};

describe("a reference added to a slide", () => {
  it("starts a line at the foot, then joins it, and never twice", () => {
    const first = add(makeSlideSpec("blank", {}), A);
    expect(first.name).toBe("text:a");
    expect(first.text).toBe(A);
    const second = add(first.spec, B);
    expect([second.name, second.text]).toEqual(["text:a", `${A}; ${B}`]);
    expect(referenceOps(pack, second.spec, A).ops).toEqual([]);
  });
  it("joins a typed reference line at the foot, but no text elsewhere that names a year", () => {
    const at = (y: number) => makeSlideSpec("blank", { "text:a": "Jung et al., J. Chem. Phys. 147, 152716 (2017);", overrides: { slots: { "text:a": { role: "body", box: [50, y, 800, 18] } } } });
    expect(add(at(509), A).text).toBe(`Jung et al., J. Chem. Phys. 147, 152716 (2017); ${A}`);
    expect(referenceLine(pack, at(100))).toBeNull();
  });
});
