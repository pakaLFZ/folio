import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPack, makeSlideSpec, slideContentWarnings, slideLayout, slideOverlapWarnings, slideRoot, type Pack, type SlideSpec } from "../src/index.js";

const AT = "2026-10-28T00:00:00.000Z";
const raw = JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8"));
const loaded = loadPack(raw);
if (!loaded.ok) throw new Error(loaded.problems.join("\n"));
const pack: Pack = loaded.pack;

const spec = (layout: string, props: Record<string, unknown>): SlideSpec => makeSlideSpec(layout, props);
const warnings = (layout: string, props: Record<string, unknown>) => {
  const s = spec(layout, props);
  const root = slideRoot(s)!;
  return slideOverlapWarnings({ deck: "d", slide: "s010" }, pack, root.layout, slideLayout(pack, root.layout, root.props)!, root.props, AT);
};
const codes = (ws: { code: string }[]) => ws.map((w) => w.code);

describe("shape/slot overlap", () => {
  it("warns when an added shape covers a layout slot", () => {
    const out = warnings("title-and-content", {
      title: "A title",
      overrides: { slots: { "shape:a": { role: "shape", box: [25.7, 19.8, 200, 40] } } },
      "shape:a": { kind: "rect" },
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ code: "FOLIO-SHP-001", severity: "warning", kind: "fail", source: "shape", location: { deck: "d", slide: "s010", slot: "shape:a" } });
    expect(out[0]!.message).toMatch(/^Slot shape:a overlaps title \(/);
  });

  it("leaves the pack's own layouts quiet: two filled layout slots never warn", () => {
    const out = warnings("note-figure", {
      title: "Title",
      "set-id": "S01",
      note: "Notes",
      caption: "Caption",
    });
    expect(out).toEqual([]);
  });

  it("warns when a layout slot's box override covers another slot", () => {
    const out = warnings("title-and-content", {
      title: "Title",
      body: "Body text",
      overrides: { slots: { title: { box: [25.7, 109.8, 908.7, 100] } } },
    });
    expect(codes(out)).toEqual(["FOLIO-SHP-001"]);
    expect(out[0]!.location.slot).toBe("title");
    expect(out[0]!.message).toContain("body");
  });

  it("does not warn below 0.5 pt of overlap on either axis", () => {
    const touch = warnings("title-and-content", {
      title: "Title",
      overrides: { slots: { "shape:a": { role: "shape", box: [25.7, 49.3, 100, 40] } } },
      "shape:a": { kind: "rect" },
    });
    expect(touch).toEqual([]);
    const real = warnings("title-and-content", {
      title: "Title",
      overrides: { slots: { "shape:a": { role: "shape", box: [25.7, 49.0, 100, 40] } } },
      "shape:a": { kind: "rect" },
    });
    expect(real).toHaveLength(1);
  });

  it("never reports a slot flowing below another", () => {
    const out = warnings("plot-table", {
      "table:b": { columns: ["a"], rows: [["1"]] },
      note: "A note under the table",
      overrides: { slots: { note: { box: [490.0, 117.6, 444.4, 233.0] } } },
    });
    expect(out).toEqual([]);
  });

  it("never reports a label or caption on the figure it describes", () => {
    const out = warnings("three-figures", {
      "label:a": "Figure one",
      "fig:a": "fig/a.png",
      overrides: { slots: { "label:a": { box: [25.7, 159.0, 290.9, 40] } } },
    });
    expect(out).toEqual([]);
  });

  it("warns when a label covers a figure it does not describe", () => {
    const out = warnings("three-figures", {
      "fig:a": "fig/a.png",
      overrides: { slots: { "label:x": { role: "label", box: [25.7, 182.0, 290.9, 23] } } },
      "label:x": "Not its label",
    });
    expect(codes(out)).toEqual(["FOLIO-SHP-001"]);
    expect(out[0]!.message).toContain("label:x");
  });

  it("names both slots and the size, and keeps a stable fingerprint across sizes", () => {
    const mk = (box: [number, number, number, number]) => warnings("title-and-content", { title: "Title", overrides: { slots: { "shape:a": { role: "shape", box } } }, "shape:a": { kind: "rect" } })[0]!;
    const small = mk([25.7, 19.8, 200, 40]);
    const big = mk([25.7, 19.8, 300, 60]);
    expect(small.id).toBe(big.id);
    expect(small.args).toMatchObject({ a: "shape:a", b: "title" });
    expect(small.fix?.description).toBe("Move or resize shape:a or title so their boxes do not overlap.");
  });
});

describe("folio check wiring", () => {
  it("lists FOLIO-SHP-001 among slide content warnings", () => {
    const s = spec("title-and-content", { title: "Title", overrides: { slots: { "shape:a": { role: "shape", box: [25.7, 19.8, 200, 40] } } }, "shape:a": { kind: "rect" } });
    expect(slideContentWarnings({ deck: "d", slide: "s010" }, s, pack, AT).some((w) => w.code === "FOLIO-SHP-001")).toBe(true);
  });
});
