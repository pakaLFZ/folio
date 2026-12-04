import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { makeSlideSpec } from "@folio/core";
import { loadPackDir } from "../src/workspace.js";
import { emu } from "../src/pptx/parts.js";
import { isBlockPictureSlot, pictureDescription, textRuns, writeDeckPptx } from "../src/pptx/deck.js";
import { htmlToMarkup } from "../src/pptx.js";
import { cornerAdj, roundRectGeometry } from "../src/pptx/geometry.js";

const root = join(import.meta.dirname, "../../..");
const packDir = join(root, "templates/nus-icl");
const loaded = loadPackDir(packDir);
if (!loaded.ok) throw new Error(loaded.problems.join("; "));
const pack = loaded.loaded.pack;
const xml = (files: Record<string, Uint8Array>, path: string) => strFromU8(files[path]!);

describe("deck PowerPoint writer", () => {
  it("writes native editable inline and display Office Math", () => {
    const source = 'Barrier $E_\\mathrm{B} = 0.51$ eV $$\\frac{a}{b}$$';
    const slide = makeSlideSpec('plot-table', { caption: source });
    const result = writeDeckPptx(pack, packDir, root, [{ id: 's001', spec: slide }]);
    const part = xml(unzipSync(result.bytes), 'ppt/slides/slide1.xml');
    expect(part).toContain('<a14:m');
    expect(part).toContain('<m:sSub>');
    expect(part).toContain('<m:oMathPara>');
    expect(part).toContain('<m:f>');
    expect(part).toContain('Barrier ');
    expect(result.approximations).toEqual([]);
  });
  it("warns and retains editable LaTeX source when math conversion fails", () => {
    const warnings: string[] = [];
    const runs = textRuns('A $\\unknown{x}$ B', pack, pack.roles.body!, '#000000', (reason) => warnings.push(reason));
    expect(runs).toContain('<a:t xml:space="preserve">$\\unknown{x}$</a:t>');
    expect(warnings[0]).toContain('math conversion failed');
  });
  it("writes editable list paragraphs with level, indent and restart", () => {
    const slide = makeSlideSpec('plot-table', { caption: '- first\n  - child\n4. one\n7. two\nplain\n9. again' });
    const part = xml(unzipSync(writeDeckPptx(pack, packDir, root, [{ id: 's001', spec: slide }]).bytes), 'ppt/slides/slide1.xml');
    expect(part).toContain('<a:buChar char="•"/>');
    expect(part).toContain('<a:buChar char="–"/>');
    expect(part).toContain('lvl="1"');
    expect(part).toContain('indent="-');
    expect(part.match(/<a:buAutoNum type="arabicPeriod" startAt="1"\/>/g)).toHaveLength(2);
    expect(part).toContain('<a:buAutoNum type="arabicPeriod" startAt="2"/>');
    expect(part).not.toContain('xml:space="preserve">- first');
  });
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
  it("writes every mixed character run with editable properties", () => {
    const runs = textRuns("A [[size=24;color=magenta;font=Liberation Sans;bold;italic;underline;strike;sup;highlight=#ffee00|B]] C", pack, pack.roles.body!, "#000000");
    expect(runs.match(/<a:r>/g)).toHaveLength(3);
    expect(runs).toContain('sz="2400"');
    expect(runs).toContain('b="1" i="1" u="sng" strike="sngStrike" baseline="30000"');
    expect(runs).toContain('<a:highlight>');
    expect(runs).toContain('typeface="Liberation Sans"');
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
  it("writes the table's column widths as gridCol widths, an even split without them", () => {
    const [name, definition] = Object.entries(pack.layouts).find(([, l]) => Object.values(l.slots).some((s) => s.role === "table"))!;
    const [table, slot] = Object.entries(definition.slots).find(([, s]) => s.role === "table")!;
    const grid = (value: unknown) => [...xml(unzipSync(writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: makeSlideSpec(name, { [table]: value }) }]).bytes), "ppt/slides/slide1.xml").matchAll(/<a:gridCol w="(\d+)"\/>/g)].map((m) => Number(m[1]));
    const width = emu(slot.box[2]);
    expect(grid({ columns: ["A", "B"], rows: [["one", "two"]], widths: [0.25, 0.75] })).toEqual([Math.round(width * 0.25), Math.round(width * 0.75)]);
    expect(grid({ columns: ["A", "B"], rows: [["one", "two"]] })).toEqual([Math.round(width / 2), Math.round(width / 2)]);
  });
  it("leaves a draft shape out of the slide and reports it, keeping a final one", () => {
    const slide = makeSlideSpec("blank", {
      overrides: { slots: { "shape:a": { role: "shape", box: [100, 120, 200, 80], draft: true }, "shape:b": { role: "shape", box: [100, 220, 200, 80] } } },
      "shape:a": { kind: "rect", text: "DRAFTBOX" },
      "shape:b": { kind: "rect", text: "FINALBOX" },
    });
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }]);
    const part = xml(unzipSync(result.bytes), "ppt/slides/slide1.xml");
    expect(part).not.toContain("DRAFTBOX");
    expect(part).toContain("FINALBOX");
    expect(result.drafts).toEqual([{ slide: "s001", slot: "shape:a" }]);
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
  it("writes a slide-jump hyperlink and an external hyperlink from inline links", () => {
    const slide = makeSlideSpec("plot-table", { caption: "See [next](#s002) and [the web](https://example.com)." });
    const result = writeDeckPptx(pack, packDir, root, [
      { id: "s001", spec: slide },
      { id: "s002", spec: makeSlideSpec("plot-table", { caption: "Two" }) },
    ]);
    const files = unzipSync(result.bytes);
    const part = xml(files, "ppt/slides/slide1.xml");
    expect(part).toContain('action="ppaction://hlinksldjump"');
    const rels = xml(files, "ppt/slides/_rels/slide1.xml.rels");
    expect(rels).toContain('Target="slide2.xml"');
    expect(rels).toContain('TargetMode="External"');
    expect(rels).toContain('Target="https://example.com"');
  });
  it("writes page numbers as an editable text box, numbered by deck order, and skips a skipped layout", () => {
    const slides = [
      { id: "s001", spec: makeSlideSpec("plot-table", { caption: "One" }) },
      { id: "s002", spec: makeSlideSpec("plot-table", { caption: "Two" }) },
      { id: "s003", spec: makeSlideSpec("title", { title: "Cover" }) },
    ];
    const files = unzipSync(writeDeckPptx(pack, packDir, root, slides, {}, {}, true).bytes);
    expect(xml(files, "ppt/slides/slide1.xml")).toContain('name="Page number"');
    expect(xml(files, "ppt/slides/slide1.xml")).toContain(">1</a:t>");
    expect(xml(files, "ppt/slides/slide2.xml")).toContain(">2</a:t>");
    // The title slide is in the pack's skip, so it has no number.
    expect(xml(files, "ppt/slides/slide3.xml")).not.toContain('name="Page number"');
    // Off by default: no page number text box at all.
    const off = unzipSync(writeDeckPptx(pack, packDir, root, [slides[0]!]).bytes);
    expect(xml(off, "ppt/slides/slide1.xml")).not.toContain('name="Page number"');
  });
  it("leaves a link to a missing slide out of the pptx", () => {
    const slide = makeSlideSpec("plot-table", { caption: "See [gone](#s099)." });
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }]);
    const files = unzipSync(result.bytes);
    expect(xml(files, "ppt/slides/slide1.xml")).not.toContain("hlinksldjump");
    expect(xml(files, "ppt/slides/_rels/slide1.xml.rels")).not.toContain("slide99");
  });
  it("selects code and text blocks for pictures while keeping ordinary slots native", () => {
    expect(["block", "title", "body", "table", "shape", "figure"].filter((role) => isBlockPictureSlot({ role }))).toEqual(["block"]);
  });
  it("escapes picture descriptions without losing code line breaks or indentation", () => {
    expect(pictureDescription('a & <b> "x"\n\treturn 1')).toBe('a &amp; &lt;b&gt; &quot;x&quot;&#10;&#9;return 1');
  });
  it.each(["code", "card"])("writes a %s block in its appropriate editable form", (style) => {
    const content = 'print("A&B < C")\n  return 1';
    const slide = makeSlideSpec("blank", { overrides: { slots: { "block:a": { role: "block", box: [60, 100, 400, 200], style } } }, "block:a": style === "code" ? { code: content, language: "python" } : content });
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=", "base64"));
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s003", spec: slide }], { "s003/block:a": { png, text: content, box: [60, 100, 400, 80] } });
    const part = xml(unzipSync(result.bytes), "ppt/slides/slide1.xml");
    if (style === "code") expect(part).toContain(`<p:pic><p:nvPicPr><p:cNvPr id="2" name="block:a" descr="${pictureDescription(content)}"/>`);
    else expect(part).toContain('name="block:a"');
    expect(part).toContain(`<a:ext cx="${emu(400)}" cy="${emu(80)}"/>`);
    if (style === "code") expect(result.approximations).toEqual([{ slide: "s003", slot: "block:a", reason: "rendered block" }]);
    else { expect(part).toContain('<a:r>'); expect(result.approximations).toEqual([]); }
  });
  it("writes a notes slide with the plain note, rels pointing both ways, registered in content types", () => {
    const slide = makeSlideSpec("note-figure", { note: "Hello **world**\nsecond line" });
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=", "base64"));
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }], {}, { s001: png });
    const files = unzipSync(result.bytes);
    expect(result.notes).toBe(1);
    const notes = xml(files, "ppt/notesSlides/notesSlide1.xml");
    expect(notes).toContain("<p:notes");
    expect(notes).toContain("Hello world");
    expect(notes).toContain("second line");
    expect(xml(files, "ppt/slides/_rels/slide1.xml.rels")).toContain("notesSlide");
    const notesRels = xml(files, "ppt/notesSlides/_rels/notesSlide1.xml.rels");
    expect(notesRels).toContain("notesMaster");
    expect(notesRels).toContain("../slides/slide1.xml");
    expect(xml(files, "[Content_Types].xml")).toContain("notesMaster+xml");
    expect(xml(files, "[Content_Types].xml")).toContain("notesSlide+xml");
    expect(xml(files, "ppt/presentation.xml")).toContain("<p:notesMasterIdLst>");
    // PowerPoint refuses a notes master with clrMapOvr or one sharing the slide master's theme.
    const master = xml(files, "ppt/notesMasters/notesMaster1.xml");
    expect(master).toContain("<p:clrMap ");
    expect(master).not.toContain("clrMapOvr");
    expect(xml(files, "ppt/notesMasters/_rels/notesMaster1.xml.rels")).toContain("../theme/theme2.xml");
    expect(xml(files, "ppt/theme/theme2.xml")).toBe(xml(files, "ppt/theme/theme1.xml"));
    expect(xml(files, "[Content_Types].xml")).toContain('PartName="/ppt/theme/theme2.xml"');
  });
  it("leaves a note-less deck without any notes parts", () => {
    const slide = makeSlideSpec("blank", { title: "T" });
    const result = writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }]);
    const files = unzipSync(result.bytes);
    expect(result.notes).toBe(0);
    expect(Object.keys(files).filter((p) => p.includes("notes"))).toEqual([]);
    expect(xml(files, "ppt/presentation.xml")).not.toContain("notesMasterIdLst");
    expect(xml(files, "ppt/slides/_rels/slide1.xml.rels")).not.toContain("notesSlide");
  });
});

describe("rounded corners in the PowerPoint writer", () => {
  it.each([
    [4, 400, 80, 5000],
    [6, 200, 80, 7500],
    [10, 50, 300, 20000],
    [40, 200, 60, 50000],
    [30, 60, 60, 50000],
    [0, 200, 80, 0],
    [5, 0, 80, 0],
  ])("radius %s on %s x %s pt gives adj %s", (radius, w, h, adj) => {
    expect(cornerAdj(radius, w, h)).toBe(adj);
  });
  it("writes the adj into the roundRect, and a plain rect for radius 0", () => {
    expect(roundRectGeometry(6, [0, 0, 200, 80])).toBe('<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 7500"/></a:avLst></a:prstGeom>');
    expect(roundRectGeometry(0, [0, 0, 200, 80])).toBe('<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>');
  });
  it("draws a rounded rect shape on the stroke-inset box the editor draws, with its corner written out", () => {
    const slide = makeSlideSpec("blank", {
      overrides: { slots: { "shape:a": { role: "shape", box: [100, 120, 202, 82] }, "shape:b": { role: "shape", box: [100, 220, 200, 80] }, "shape:c": { role: "shape", box: [100, 320, 200, 40] } } },
      "shape:a": { kind: "rect", radius: 8, strokeWidth: 2 },
      "shape:b": { kind: "rect", strokeWidth: 0 },
      "shape:c": { kind: "rect", radius: 50, strokeWidth: 0 },
    });
    const part = xml(unzipSync(writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }]).bytes), "ppt/slides/slide1.xml");
    const sp = (name: string) => part.match(new RegExp(`<p:sp><p:nvSpPr><p:cNvPr id="\\d+" name="${name}"/>.*?</p:sp>`))![0];
    expect(sp("shape:a")).toContain(`<a:off x="${emu(101)}" y="${emu(121)}"/><a:ext cx="${emu(200)}" cy="${emu(80)}"/>`);
    expect(sp("shape:a")).toContain('<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom>');
    expect(sp("shape:b")).toContain('<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>');
    expect(sp("shape:b")).toContain('<a:ln w="0"><a:noFill/>');
    expect(sp("shape:c")).toContain('<a:gd name="adj" fmla="val 50000"/>');
    expect(part).not.toContain('prst="roundRect"><a:avLst/>');
  });
  it("exports a card block's radius as a rounded text box instead of a square one", () => {
    const slide = makeSlideSpec("blank", { overrides: { slots: { "block:a": { role: "block", box: [60, 100, 400, 200], style: "card" } } }, "block:a": "Rounded card" });
    const part = xml(unzipSync(writeDeckPptx(pack, packDir, root, [{ id: "s001", spec: slide }], { "s001/block:a": { box: [60, 100, 400, 80] } }).bytes), "ppt/slides/slide1.xml");
    const radius = pack.blocks.card!.radius;
    expect(radius).toBeGreaterThan(0);
    expect(part).toContain(`<a:ext cx="${emu(400)}" cy="${emu(80)}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${cornerAdj(radius, 400, 80)}"/></a:avLst></a:prstGeom>`);
  });
});

describe("htmlToMarkup", () => {
  it("retains an inline size and italic style around a chemical subscript", () => {
    expect(htmlToMarkup('<span data-run-size="24" data-run-color="magenta"><i>CO<sub>2</sub></i></span>')).toBe('[[size=24;color=magenta;italic|CO_{2}]]');
  });
  it("restores bold, sub- and superscript markup from rendered HTML", () => {
    expect(htmlToMarkup("A <strong>bold</strong> X<sub>2</sub> Y<sup>3</sup>")).toBe("A **bold** X_{2} Y^{3}");
  });
  it("turns a line break into a newline and decodes entities", () => {
    expect(htmlToMarkup("CO<sub>2</sub> &amp; H<br>N<sub>2</sub>")).toBe("CO_{2} & H\nN_{2}");
  });
  it("leaves plain text alone", () => {
    expect(htmlToMarkup("plain text")).toBe("plain text");
  });
});
