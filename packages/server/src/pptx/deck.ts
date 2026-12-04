/** Add editable deck slides to the pack's existing OOXML package. */
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";
import { backgroundOf, columnAlign, columnWidthsOf, cssColor, fontFamily, pageNumberPlacement, pageNumbersFor, pageNumberText, parseLinkTarget, parseMarkup, parseParagraphs, serializeMarkup, resolveAliases, resolveBlock, resolveShape, slideLayout, slideRoot, speakerNotes, tableHeight, tableStyleOf, textSlots, type Box, type Pack, type Run, type SlideSpec, type TextStyle } from "@folio/core";
import { roundRectGeometry, strokeInsetBox } from "./geometry.js";
import { officeMath } from "./math.js";
import { contentTypes, emu, esc, HEAD, NS, notesMaster, presentation, presentationRels, rels, srgb } from "./parts.js";
import { writePptx } from "./write.js";

export interface DeckSlide { id: string; spec: SlideSpec }
export interface Approximation { slide: string; slot: string; reason: string }
export interface DraftLeftOut { slide: string; slot: string }
export interface DeckPptx { bytes: Uint8Array; approximations: Approximation[]; drafts: DraftLeftOut[]; notes: number }
export interface RenderedSlot { png?: Uint8Array; text?: string; box?: Box; table?: { columns: string[]; rows: string[][] } }
export type RenderedSlots = Record<string, RenderedSlot>;
interface Context { pack: Pack; deckDir: string; files: Record<string, Uint8Array>; rels: { id: string; type: string; target: string; mode?: "external" }[]; shapes: string[]; next: number; slide: string; slideIndex: Map<string, number>; total: number; pageNumbers: unknown; linkRels: Map<string, { rid: string; action: string }>; approximations: Approximation[]; drafts: DraftLeftOut[]; rendered: RenderedSlots }
const xfrm = (b: Box) => `<a:xfrm><a:off x="${emu(b[0])}" y="${emu(b[1])}"/><a:ext cx="${emu(b[2])}" cy="${emu(b[3])}"/></a:xfrm>`;
const color = (v: string, pack?: Pack, ink = "#000000") => {
  const raw = pack ? cssColor(v, pack.colors, ink) : v;
  const hex = /^#[0-9a-f]{3}$/i.test(raw) ? `#${[...raw.slice(1)].map((x) => x + x).join("")}` : raw.slice(0, 7);
  return `<a:solidFill>${srgb(hex)}</a:solidFill>`;
};
const align = { left: "l", center: "ctr", right: "r", justify: "just" } as const;
const anchor = { top: "t", middle: "ctr", bottom: "b" } as const;

function mathParagraphs(runs: Run[]): Run[][] {
  if (!runs.length) return [[]];
  const groups: Run[][] = [[]];
  for (const run of runs) {
    if (run.math === "display") {
      if (groups.at(-1)!.length) groups.push([]);
      groups.at(-1)!.push(run);
      groups.push([]);
    } else groups.at(-1)!.push(run);
  }
  return groups.filter((group) => group.length);
}

/** One link's relationship, created once per target and reused. */
function linkRel(c: Context, target: string): { rid: string; action: string } | null {
  const cached = c.linkRels.get(target);
  if (cached) return cached;
  const parsed = parseLinkTarget(target);
  if (!parsed) return null;
  const rid = `rId${c.rels.length + 2}`;
  let rel: { rid: string; action: string } | null = null;
  if (parsed.kind === "url") {
    c.rels.push({ id: rid, type: "hyperlink", target: parsed.href, mode: "external" });
    rel = { rid, action: "" };
  } else {
    const n = c.slideIndex.get(parsed.id);
    if (n !== undefined) {
      c.rels.push({ id: rid, type: "slide", target: `slide${n}.xml` });
      rel = { rid, action: ' action="ppaction://hlinksldjump"' };
    }
  }
  if (rel) c.linkRels.set(target, rel);
  return rel;
}

/** The `<a:hlinkClick/>` of a run or a shape's cNvPr, or "" for a dangling or unknown target. */
function hlinkClick(c: Context, target: string): string {
  const rel = linkRel(c, target);
  return rel ? `<a:hlinkClick r:id="${rel.rid}"${rel.action}/>` : "";
}

/** Every visible run has its own editable DrawingML character properties. */
export function textRuns(value: string, pack: Pack, style: TextStyle, ink: string, warning?: (reason: string) => void, link?: (target: string) => string, slotLink?: string): string {
  return parseMarkup(value).map((r) => {
    if (r.math) {
      try { return officeMath(r.text, r.math === "display"); }
      catch (error) {
        warning?.(`math conversion failed: ${error instanceof Error ? error.message : String(error)}; kept editable LaTeX source`);
        r = { ...r, text: `${r.math === "display" ? "$$" : "$"}${r.text}${r.math === "display" ? "$$" : "$"}`, math: undefined };
      }
    }
    const attrs = `lang="en-US" sz="${Math.round((r.size ?? style.size) * 100)}" b="${r.bold || style.weight >= 600 ? 1 : 0}" i="${r.italic || style.italic ? 1 : 0}"${r.underline ? ' u="sng"' : ""}${r.strike ? ' strike="sngStrike"' : ""}${r.script !== "none" ? ` baseline="${r.script === "sub" ? -25000 : 30000}"` : ""}`;
    const face = fontFamily(pack, r.font ?? style.font);
    const typeface = face === pack.fontFallback ? "Arial" : face;
    const highlight = r.highlight ? `<a:highlight>${srgb(cssColor(r.highlight, pack.colors, ink))}</a:highlight>` : "";
    const properties = `<a:rPr ${attrs}>${color(r.color ?? style.color ?? ink, pack, ink)}${highlight}<a:latin typeface="${esc(typeface)}"/></a:rPr>`;
    const effective = r.link ?? slotLink;
    const hlink = effective && link ? link(effective) : "";
    return r.text.split("\u2028").map((part, index) => `${index ? "<a:br/>" : ""}<a:r>${properties}${hlink}<a:t xml:space="preserve">${esc(style.transform === "uppercase" ? part.toUpperCase() : part)}</a:t></a:r>`).join("");
  }).join("");
}
function textShape(c: Context, name: string, value: string, box: Box, style: TextStyle, ink: string, fill?: string | null, border?: { color: string; width: number; dash: string } | null, padding = 0, ph?: string, slotLink?: string | null, radius = 0): void {
  const id = c.next++;
  const phXml = ph === undefined ? "" : ph === "title" ? '<p:ph type="title"/>' : `<p:ph idx="${ph}"/>`;
  const link = (target: string) => hlinkClick(c, target);
  const paras = parseParagraphs(value).flatMap((paragraph) => mathParagraphs(paragraph.runs).map((runs) => {
    const level = paragraph.level - 1;
    const display = runs.length === 1 && runs[0]!.math === "display";
    const list = paragraph.kind && !display;
    const indent = list ? ` lvl="${level}" marL="${emu(22 + level * 18)}" indent="-${emu(12)}"` : "";
    const bullet = list && paragraph.kind === "bullet" ? `<a:buChar char="${["•", "–", "▪"][level]}"/>` : list && paragraph.kind === "number" ? `<a:buAutoNum type="${["arabicPeriod", "alphaLcPeriod", "romanLcPeriod"][level]}" startAt="${paragraph.ordinal}"/>` : "";
    return `<a:p><a:pPr algn="${display ? "ctr" : align[style.align]}"${indent}><a:lnSpc><a:spcPct val="${Math.round(style.lineHeight * 100000 / 1.2)}"/></a:lnSpc>${bullet}</a:pPr>${textRuns(serializeMarkup(runs), c.pack, style, ink, (reason) => c.approximations.push({ slide: c.slide, slot: name, reason }), link, slotLink ?? undefined)}<a:endParaRPr lang="en-US"/></a:p>`;
  })).join("");
  const paint = fill ? color(fill, c.pack, ink) : "<a:noFill/>";
  const stroke = border ? `<a:ln w="${emu(border.width)}">${color(border.color, c.pack, ink)}${border.dash === "dash" ? '<a:prstDash val="dash"/>' : border.dash === "dot" ? '<a:prstDash val="dot"/>' : ""}</a:ln>` : "<a:ln><a:noFill/></a:ln>";
  c.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr>${phXml}</p:nvPr></p:nvSpPr><p:spPr>${xfrm(box)}${roundRectGeometry(radius, box)}${paint}${stroke}</p:spPr><p:txBody><a:bodyPr lIns="${emu(padding)}" rIns="${emu(padding)}" tIns="${emu(padding)}" bIns="${emu(padding)}" anchor="${anchor[style.anchor]}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`);
}
function tableShape(c: Context, name: string, value: unknown, box: Box, slot: Parameters<typeof tableStyleOf>[1], ink: string, shown?: { columns: string[]; rows: string[][] }): boolean {
  if (!value || typeof value !== "object") return false;
  let data: { columns: string[]; rows: string[][] };
  if (shown) data = shown;
  else if ("src" in value && typeof value.src === "string" && !value.src.startsWith("/") && !value.src.split(/[\\/]/).includes("..")) {
    try { data = JSON.parse(readFileSync(join(c.deckDir, value.src), "utf8")) as typeof data; } catch { return false; }
  } else data = value as typeof data;
  if (!Array.isArray(data.columns) || !Array.isArray(data.rows) || !data.columns.length) return false;
  const { style } = tableStyleOf(c.pack, slot, value);
  const rows = style.header ? [data.columns, ...data.rows] : data.rows;
  const rowH = tableHeight(style, data.rows.length) / Math.max(rows.length, 1);
  const cell = (s: string, r: number, col: number) => {
    const fill = r === 0 && style.header ? style.headerFill : r % 2 === 0 ? style.bandFill ?? style.fill : style.fill;
    const inkCell = r === 0 && style.header ? style.headerInk ?? style.ink ?? ink : style.ink ?? ink;
    const cellStyle = { ...c.pack.roles.body!, size: style.size, lineHeight: style.lineHeight, align: columnAlign(style, col), color: inkCell, font: style.font } as TextStyle;
    const edge = (side: string, enabled: boolean) => enabled && style.rule.width ? `<a:ln${side} w="${emu(style.rule.width)}">${color(style.rule.color, c.pack, ink)}</a:ln${side}>` : "";
    const border = edge("L", col === 0 && style.rule.outer) + edge("R", col === data.columns.length - 1 ? style.rule.outer : style.rule.columns) + edge("T", r === 0 && style.rule.outer) + edge("B", r === rows.length - 1 ? style.rule.outer : style.rule.rows);
    return `<a:tc><a:txBody><a:bodyPr><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${align[cellStyle.align]}"/>${textRuns(s, c.pack, cellStyle, inkCell, (reason) => c.approximations.push({ slide: c.slide, slot: `${name}[${r},${col}]`, reason }))}</a:p></a:txBody><a:tcPr marL="${emu(style.cellPad[3])}" marR="${emu(style.cellPad[1])}" marT="${emu(style.cellPad[0])}" marB="${emu(style.cellPad[2])}">${fill ? color(fill, c.pack, ink) : "<a:noFill/>"}${border}</a:tcPr></a:tc>`;
  };
  const fractions = columnWidthsOf(value, data.columns.length) ?? data.columns.map(() => 1 / data.columns.length);
  const widths = fractions.map((f) => `<a:gridCol w="${Math.round(emu(box[2]) * f)}"/>`).join("");
  const body = rows.map((row, i) => `<a:tr h="${emu(rowH)}">${row.map((s, j) => cell(s, i, j)).join("")}</a:tr>`).join("");
  c.shapes.push(`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${c.next++}" name="${esc(name)}"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${xfrm(box).replace("a:xfrm", "p:xfrm").replace("/a:xfrm", "/p:xfrm")}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="${style.header ? 1 : 0}" bandRow="${style.bandFill ? 1 : 0}"/><a:tblGrid>${widths}</a:tblGrid>${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`);
  return true;
}
function imageBytes(c: Context, name: string, bytes: Uint8Array, extension: string, box: Box, description?: string, slotLink?: string | null): void {
  const target = `deck-${c.slide}-${c.next}${extension}`;
  c.files[`ppt/media/${target}`] = bytes;
  const rid = `rId${c.rels.length + 2}`;
  c.rels.push({ id: rid, type: "image", target: `../media/${target}` });
  const hlink = slotLink ? hlinkClick(c, slotLink) : "";
  const id = c.next++;
  const cNvPr = hlink ? `<p:cNvPr id="${id}" name="${esc(name)}"${description === undefined ? "" : ` descr="${pictureDescription(description)}"`}>${hlink}</p:cNvPr>` : `<p:cNvPr id="${id}" name="${esc(name)}"${description === undefined ? "" : ` descr="${pictureDescription(description)}"`}/>`;
  c.shapes.push(`<p:pic><p:nvPicPr>${cNvPr}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
}

/** Preserve code whitespace in an XML attribute as well as escaping markup. */
export const pictureDescription = (plainText: string): string => esc(plainText).replace(/\r/g, "&#13;").replace(/\n/g, "&#10;").replace(/\t/g, "&#9;");

/** Every BlockSlot uses browser rendering, regardless of its text or code style. */
export const isBlockPictureSlot = (slot: { role: string }): boolean => slot.role === "block";
function imageShape(c: Context, name: string, file: string, box: Box, slotLink?: string | null): boolean {
  const extension = extname(file).toLowerCase();
  if (![".png", ".jpg", ".jpeg", ".gif"].includes(extension) || file.startsWith("/") || file.split(/[\\/]/).includes("..")) return false;
  let bytes: Uint8Array;
  try { bytes = readFileSync(join(c.deckDir, file)); } catch { return false; }
  imageBytes(c, name, bytes, extension, box, undefined, slotLink);
  return true;
}
function shapeShape(c: Context, name: string, value: unknown, slot: Parameters<typeof resolveShape>[1], ink: string): boolean {
  const s = resolveShape(c.pack, slot, value, ink);
  if (!s) return false;
  const line = s.kind === "line" || s.kind === "arrow";
  const drawn = strokeInsetBox(slot.box, s.strokeWidth);
  const geometry = line ? '<a:prstGeom prst="line"><a:avLst/></a:prstGeom>' : s.kind === "ellipse" ? '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>' : roundRectGeometry(s.radius, drawn);
  const lineBox: Box = [slot.box[0] + Math.min(s.from[0], s.to[0]), slot.box[1] + Math.min(s.from[1], s.to[1]), Math.max(0.01, Math.abs(s.to[0] - s.from[0])), Math.max(0.01, Math.abs(s.to[1] - s.from[1]))];
  const flipped = (s.to[0] - s.from[0]) * (s.to[1] - s.from[1]) < 0;
  const transform = line ? xfrm(lineBox).replace("<a:xfrm>", `<a:xfrm${flipped ? ' flipV="1"' : ""}>`) : xfrm(drawn);
  const heads = line ? `${s.heads === "start" || s.heads === "both" ? '<a:headEnd type="triangle"/>' : ""}${s.heads === "end" || s.heads === "both" ? '<a:tailEnd type="triangle"/>' : ""}` : "";
  const hlink = slot.link ? hlinkClick(c, slot.link) : "";
  const id = c.next++;
  const cNvPr = hlink ? `<p:cNvPr id="${id}" name="${esc(name)}">${hlink}</p:cNvPr>` : `<p:cNvPr id="${id}" name="${esc(name)}"/>`;
  c.shapes.push(`<p:sp><p:nvSpPr>${cNvPr}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${transform}${geometry}${s.fill === "none" || line ? "<a:noFill/>" : color(s.fill)}<a:ln w="${emu(s.strokeWidth)}">${s.stroke === "none" || s.strokeWidth === 0 ? "<a:noFill/>" : color(s.stroke)}${s.dash !== "solid" ? `<a:prstDash val="${s.dash === "dot" ? "dot" : "dash"}"/>` : ""}${heads}</a:ln></p:spPr></p:sp>`);
  if (s.text) textShape(c, `${name} text`, s.text, slot.box, s.textStyle, ink, undefined, undefined, 0, undefined, slot.link);
  return true;
}
/** One notes slide part: the note text as plain paragraphs and the slide's thumbnail. */
function notesSlideXml(note: string, imageRid: string): string {
  const paragraphs = note.split("\n").map((line) => `<a:p><a:r><a:rPr lang="en-US" sz="1200"/><a:t xml:space="preserve">${esc(line)}</a:t></a:r></a:p>`).join("");
  return `${HEAD}<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody></p:sp><p:pic><p:nvPicPr><p:cNvPr id="3" name="Slide Image Placeholder 3"/><p:cNvPicPr><a:picLocks noGrp="1" noChangeAspect="1"/></p:cNvPicPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="${imageRid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr/></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
}

function writeSlide(c: Context, slide: DeckSlide): { xml: string; layout: string } {
  const root = slideRoot(slide.spec);
  if (!root) throw new Error(`slide ${slide.id} has no root`);
  const layout = slideLayout(c.pack, root.layout, root.props);
  if (!layout) throw new Error(`slide ${slide.id} uses unknown layout ${root.layout}`);
  const props = resolveAliases(root.props, layout.aliases);
  const bg = backgroundOf(c.pack, layout, typeof props.background === "string" ? props.background : null);
  const texts = new Map(textSlots(c.pack, layout).map((t) => [t.name, t]));
  const baseSlots = c.pack.layouts[root.layout]?.slots ?? {};
  c.slide = slide.id;
  for (const [name, slot] of Object.entries(layout.slots)) {
    const value = props[name];
    if (value === null || value === undefined || value === "") continue;
    if (slot.draft) { c.drafts.push({ slide: slide.id, slot: name }); continue; }
    const rendered = c.rendered[`${slide.id}/${name}`];
    const box = rendered?.box ?? slot.box;
    const t = texts.get(name);
    const baseIndex = Object.keys(baseSlots).indexOf(name);
    const titleBefore = Object.entries(baseSlots).slice(0, baseIndex).some(([, s]) => s.role === "title");
    const ph = baseIndex < 0 ? undefined : slot.role === "title" && !titleBefore ? "title" : String(baseIndex + 10);
    if (isBlockPictureSlot(slot) && resolveBlock(c.pack, slot, value, bg.ink).kind === "text" && typeof value === "string") {
      const block = resolveBlock(c.pack, slot, value, bg.ink);
      textShape(c, name, slot.hook ? rendered?.text ?? value : value, box, block.textStyle, bg.ink, block.fill === "none" ? null : block.fill, block.border, block.padding, undefined, slot.link, block.radius);
    }
    else if (isBlockPictureSlot(slot)) {
      if (!rendered?.png) throw new Error(`${slide.id}/${name} has no rendered block picture`);
      const block = resolveBlock(c.pack, slot, value, bg.ink);
      imageBytes(c, name, rendered.png, ".png", box, block.kind === "code" ? block.content ?? "" : rendered.text ?? block.content ?? "", slot.link);
      c.approximations.push({ slide: slide.id, slot: name, reason: "rendered block" });
    }
    else if (t && typeof value === "string") textShape(c, name, slot.hook ? rendered?.text ?? value : value, box, t.style, bg.ink, slot.fill, slot.border, slot.padding ?? 0, ph, slot.link);
    else if (slot.role === "table" && tableShape(c, name, value, box, slot, bg.ink, rendered?.table)) continue;
    else if (slot.role === "shape" && shapeShape(c, name, value, { ...slot, box }, bg.ink)) continue;
    else if (slot.role === "figure" && slot.fit === "fill" && typeof value === "string" && imageShape(c, name, value, box, slot.link)) continue;
    else if (slot.role === "figure" && rendered?.png) { imageBytes(c, name, rendered.png, ".png", box, undefined, slot.link); if (typeof value !== "string" || value.toLowerCase().endsWith(".svg")) c.approximations.push({ slide: slide.id, slot: name, reason: "rendered figure" }); }
    else if (slot.role === "figure" && typeof value === "string" && imageShape(c, name, value, box, slot.link)) continue;
    else if (rendered?.png) { imageBytes(c, name, rendered.png, ".png", box, undefined, slot.link); c.approximations.push({ slide: slide.id, slot: name, reason: "rendered picture" }); }
    else throw new Error(`${slide.id}/${name} could not be rendered as a PowerPoint object or picture`);
  }
  const pageSpec = pageNumbersFor(c.pack, root.layout, c.pageNumbers);
  if (pageSpec) {
    const n = c.slideIndex.get(slide.id)!;
    const placement = pageNumberPlacement(c.pack.canvas, pageSpec, n, c.total);
    textShape(c, "Page number", pageNumberText(pageSpec, n, c.total), placement.box, { ...pageSpec.style, align: placement.align, anchor: placement.anchor }, bg.ink, undefined, undefined, 0, undefined);
  }
  const tree = `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${c.shapes.join("")}</p:spTree>`;
  const bgXml = `<p:bg><p:bgPr>${color(bg.fill)}<a:effectLst/></p:bgPr></p:bg>`;
  return { xml: `${HEAD}<p:sld ${NS}><p:cSld>${bgXml}${tree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`, layout: bg.name === layout.background ? root.layout : `${root.layout} ${bg.name}` };
}
/** Reuse the pack export, adding slide parts and media in deck order. */
export function writeDeckPptx(pack: Pack, packDir: string, deckDir: string, slides: DeckSlide[], rendered: RenderedSlots = {}, thumbnails: Record<string, Uint8Array> = {}, pageNumbers: unknown = false): DeckPptx {
  const files: Record<string, Uint8Array> = unzipSync(writePptx(pack, packDir, deckDir));
  const approximations: Approximation[] = [];
  const drafts: DraftLeftOut[] = [];
  const names = Object.entries(pack.layouts).flatMap(([name, l]) => [name, ...Object.keys(pack.backgrounds).filter((b) => b !== l.background).map((b) => `${name} ${b}`)]);
  const notesByIndex = new Map<number, string>();
  const slideIndex = new Map(slides.map((s, i) => [s.id, i + 1]));
  for (const [i, slide] of slides.entries()) {
    const c: Context = { pack, deckDir, files, rels: [], shapes: [], next: 2, slide: slide.id, slideIndex, total: slides.length, pageNumbers, linkRels: new Map(), approximations, drafts, rendered };
    const part = writeSlide(c, slide);
    const note = speakerNotes(pack, slide.spec).join("\n");
    const slideRels = [{ id: "rId1", type: "slideLayout", target: `../slideLayouts/slideLayout${names.indexOf(part.layout) + 1}.xml` }, ...c.rels];
    if (note) {
      slideRels.push({ id: `rId${c.rels.length + 2}`, type: "notesSlide", target: `../notesSlides/notesSlide${i + 1}.xml` });
      notesByIndex.set(i, note);
    }
    files[`ppt/slides/slide${i + 1}.xml`] = strToU8(part.xml);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = strToU8(rels(slideRels));
  }
  const put = (path: string, s: string) => { files[path] = strToU8(s); };
  const notesMasterRid = `rId${6 + slides.length}`;
  const notesMasterLst = notesByIndex.size ? `<p:notesMasterIdLst><p:notesMasterId r:id="${notesMasterRid}"/></p:notesMasterIdLst>` : "";
  put("ppt/presentation.xml", presentation(pack.canvas.w, pack.canvas.h).replace("<p:sldSz", `${notesMasterLst}<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 6}"/>`).join("")}</p:sldIdLst><p:sldSz`));
  put("ppt/_rels/presentation.xml.rels", presentationRels().replace("</Relationships>", `${slides.map((_, i) => `<Relationship Id="rId${i + 6}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join("")}${notesByIndex.size ? `<Relationship Id="${notesMasterRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>` : ""}</Relationships>`));
  const extensions = [...new Set(Object.keys(files).filter((p) => p.startsWith("ppt/media/")).map((p) => extname(p).slice(1)))];
  const notesOverrides = notesByIndex.size ? `<Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>${[...notesByIndex.keys()].map((i) => `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`).join("")}` : "";
  put("[Content_Types].xml", contentTypes(names.length, extensions).replace("</Types>", `${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}${notesOverrides}</Types>`));
  put("docProps/app.xml", strFromU8(files["docProps/app.xml"]!).replace("<Slides>0</Slides>", `<Slides>${slides.length}</Slides>`));
  if (notesByIndex.size) {
    // PowerPoint refuses a notes master that shares the slide master's theme part, so it gets its own copy.
    files["ppt/theme/theme2.xml"] = files["ppt/theme/theme1.xml"]!;
    put("ppt/notesMasters/notesMaster1.xml", notesMaster());
    put("ppt/notesMasters/_rels/notesMaster1.xml.rels", rels([{ id: "rId1", type: "theme", target: "../theme/theme2.xml" }]));
    for (const [i, note] of notesByIndex) {
      const slide = slides[i]!;
      const thumb = thumbnails[slide.id];
      if (!thumb) throw new Error(`slide ${slide.id} has notes but no rendered thumbnail to place in its notes slide`);
      const mediaTarget = `deck-notes-${slide.id}.png`;
      files[`ppt/media/${mediaTarget}`] = thumb;
      files[`ppt/notesSlides/notesSlide${i + 1}.xml`] = strToU8(notesSlideXml(note, "rId3"));
      files[`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`] = strToU8(rels([
        { id: "rId1", type: "notesMaster", target: "../notesMasters/notesMaster1.xml" },
        { id: "rId2", type: "slide", target: `../slides/slide${i + 1}.xml` },
        { id: "rId3", type: "image", target: `../media/${mediaTarget}` },
      ]));
    }
  }
  return { bytes: zipSync(files), approximations, drafts, notes: notesByIndex.size };
}
