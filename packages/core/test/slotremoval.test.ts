import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applySlidePatch, formatOverrideProblem, loadPack, makeSlideSpec, promoteOverrides, removedSlots, resolveOverrides, slideContentWarnings, slideLayout, slideWriteRefusal, slotRemove, slotRestore, type Pack, type PatchOp, type SlideSpec } from "../src/index.js";

const AT = "2026-11-28T00:00:00.000Z";
const where = { deck: "d", slide: "s010" };
const raw = JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8"));
const loaded = loadPack(raw);
if (!loaded.ok) throw new Error(loaded.problems.join("\n"));
const pack: Pack = loaded.pack;
const slide = (props: Record<string, unknown>) => makeSlideSpec("note-figure", props);
const rootProps = (spec: SlideSpec) => spec.elements[spec.root]!.props;

function apply(spec: SlideSpec, ops: PatchOp[]): SlideSpec {
  const result = applySlidePatch(spec, ops);
  if (!result.ok) throw new Error(result.reason);
  return result.spec;
}

describe("removing a slot of the layout from a slide", () => {
  it("drops the slot and its content in one patch, and restore puts the slot back", () => {
    const spec = slide({ title: "T", "set-id": "ID 1" });
    const removed = slotRemove(spec, pack, "set-id");
    if (!removed.ok) throw new Error(removed.reason);
    const next = apply(spec, removed.ops);
    expect(rootProps(next)).toEqual({ title: "T", overrides: { slots: { "set-id": { hidden: true } } } });
    expect(slideLayout(pack, "note-figure", rootProps(next))!.slots["set-id"]).toBeUndefined();
    expect(removedSlots(pack, "note-figure", rootProps(next))).toEqual(["set-id"]);
    const restored = slotRestore(next, pack, "set-id");
    if (!restored.ok) throw new Error(restored.reason);
    expect(rootProps(apply(next, restored.ops))).toEqual({ title: "T" });
  });
  it("keeps the slot's other overrides on restore", () => {
    const spec = slide({ overrides: { slots: { note: { lines: 3, hidden: true } } } });
    const restored = slotRestore(spec, pack, "note");
    if (!restored.ok) throw new Error(restored.reason);
    expect(rootProps(apply(spec, restored.ops)).overrides).toEqual({ slots: { note: { lines: 3 } } });
  });
  it("refuses by name: an unknown slot, an added slot, a slot already removed or never removed", () => {
    const added = slide({ overrides: { slots: { headline: { role: "title", box: [0, 0, 10, 10] } } } });
    expect(slotRemove(slide({}), pack, "nothing")).toMatchObject({ ok: false, reason: expect.stringContaining('"nothing" is not a slot of layout note-figure') });
    expect(slotRemove(added, pack, "headline")).toMatchObject({ ok: false, reason: expect.stringContaining("--clear slots.headline") });
    expect(slotRemove(slide({ overrides: { slots: { note: { hidden: true } } } }), pack, "note")).toMatchObject({ ok: false, reason: expect.stringContaining("folio slot restore") });
    expect(slotRestore(slide({}), pack, "note")).toMatchObject({ ok: false, reason: expect.stringContaining("is not removed") });
    const problems = resolveOverrides(pack, "note-figure", { slots: { headline: { hidden: true } } }).problems.map(formatOverrideProblem);
    expect(problems).toEqual([expect.stringMatching(/^overrides\.slots\.headline\.hidden: only a slot of layout note-figure can be removed/)]);
  });
  it("is skipped by the checker, and content left for it is reported with the fix", () => {
    const clean = slide({ title: "T", overrides: { slots: { "set-id": { hidden: true } } } });
    expect(slideContentWarnings(where, clean, pack, AT)).toEqual([]);
    const left = slide({ "set-id": "ID 1", overrides: { slots: { "set-id": { hidden: true } } } });
    const warned = slideContentWarnings(where, left, pack, AT);
    expect(warned.map((w) => w.code)).toEqual(["FOLIO-SPEC-001"]);
    expect(JSON.stringify(warned)).toContain("folio slot restore");
    expect(slideWriteRefusal(pack, {}, null, left)).toContain("a slot this slide has removed");
  });
  it("frees a slot that sat below the removed one", () => {
    const layout = slideLayout(pack, "plot-table", { overrides: { slots: { "table:b": { hidden: true } } } })!;
    expect(layout.slots["table:b"]).toBeUndefined();
    expect(layout.slots.note!.below).toBeNull();
  });
  it("is carried into a new layout by promote and refused for the shared layout", () => {
    const props = { overrides: { slots: { "set-id": { hidden: true } } } };
    const built = promoteOverrides(raw, pack, "note-figure", props, { as: "note-figure-bare" });
    if (!built.ok) throw new Error(built.problems.join("\n"));
    expect(Object.keys((built.edits.layout.value as { slots: object }).slots)).not.toContain("set-id");
    const shared = promoteOverrides(raw, pack, "note-figure", props, { into: true });
    expect(shared).toMatchObject({ ok: false });
    expect(JSON.stringify(shared)).toContain("promote with --as NAME");
  });
});
