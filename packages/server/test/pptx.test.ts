import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { makeSlideSpec } from "@folio/core";
import { loadPackDir } from "../src/workspace.js";
import { emu } from "../src/pptx/parts.js";
import { textRuns, writeDeckPptx } from "../src/pptx/deck.js";

const root = join(import.meta.dirname, "../../..");
const packDir = join(root, "templates/nus-icl");
const loaded = loadPackDir(packDir);
if (!loaded.ok) throw new Error(loaded.problems.join("; "));
const pack = loaded.loaded.pack;
const xml = (files: Record<string, Uint8Array>, path: string) => strFromU8(files[path]!);

describe("deck PowerPoint writer", () => {
  it("converts pt to EMU exactly", () => {
    expect(emu(1)).toBe(12700);
    expect(emu(960)).toBe(12192000);
  });
  it("builds native bold and script runs without autofit", () => {
    const runs = textRuns("A **bold** X_{2} Y^{3}", pack, pack.roles.body!, "#000000");
    expect(runs).toContain(' b="1"');
    expect(runs).toContain('baseline="-25000"');
    expect(runs).toContain('baseline="30000"');
    expect(runs).toContain("<a:t xml:space=\"preserve\">bold</a:t>");
  });
  it("links slides to layouts and writes an editable table", () => {
    const layout = Object.entries(pack.layouts).find(([, l]) => Object.values(l.slots).some((s) => s.role === "table"));
    if (!layout) throw new Error("fixture pack has no table layout");
    const [name, definition] = layout;
    const table = Object.entries(definition.slots).find(([, s]) => s.role === "table")![0];
    const slide = makeSlideSpec(name, { [table]: { columns: ["A", "B"], rows: [["one", "two"]] } });
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }]);
    const files = unzipSync(result.bytes);
    const part = xml(files, "ppt/slides/slide1.xml");
    expect(part).toContain("<a:tbl>");
    expect(part).toContain("<p:xfrm>");
    expect(part).toContain("one");
    expect(xml(files, "ppt/presentation.xml")).toContain("<p:sldId ");
    expect(xml(files, "ppt/slides/_rels/slide1.xml.rels")).toContain("slideLayout");
    expect(xml(files, "[Content_Types].xml")).toContain("presentationml.slide+xml");
    expect(result.approximations).toEqual([]);
  });
  it("embeds a rendered figure as a picture and lists the approximation", () => {
    const layout = Object.entries(pack.layouts).find(([, l]) => Object.values(l.slots).some((s) => s.role === "figure"))!;
    const figure = Object.entries(layout[1].slots).find(([, s]) => s.role === "figure")![0];
    const slide = makeSlideSpec(layout[0], { [figure]: { hook: "plot", inputs: {} } });
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=", "base64"));
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s002", spec: slide }], { [`s002/${figure}`]: { png } });
    const files = unzipSync(result.bytes);
    expect(xml(files, "ppt/slides/slide1.xml")).toContain("<p:pic>");
    expect(Object.keys(files).some((p) => p.startsWith("ppt/media/deck-s002-"))).toBe(true);
    expect(xml(files, "ppt/slides/_rels/slide1.xml.rels")).toContain("/image");
    expect(result.approximations).toEqual([{ slide: "s002", slot: figure, reason: "rendered figure" }]);
  });
});
