/**
 * Copied elements and slides as every other program can take them (spec/live/clipboard.md): words and tables as HTML, a figure as its picture, a shape, a block or a whole slide as a picture the server draws. The editor's own copy is kept apart (elementClip.ts, slideCommands.ts); this is what goes on the system clipboard beside it.
 */
import { isTextRole, readFigureTrace, type Pack, type Role, type SlideSpec } from "@folio/core";
import { at as rooted } from "../boot";
import type { ElementClip } from "./elementClip";
import { clipHtml, copyIdIn, markupHtml, pictureHtml, tableHtml, type ClipNote } from "./clipFormat";
import { PT_PER_PX } from "./imageFigure";

const OWN_KEY = "folio.copy-id";
const PICTURE_DENSITY = 450 / 96;
const LONGEST = 6000;

interface Offer {
  html: string;
  png?: Blob;
}

/** Whether a clipboard's HTML is this browser's own last copy, whose full content the editor holds itself. */
export function isOwnCopy(html: string): boolean {
  if (drawing) return true;
  const id = copyIdIn(html);
  try {
    return id !== null && id === localStorage.getItem(OWN_KEY);
  } catch {
    return false;
  }
}

function newCopy(): string {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  try {
    localStorage.setItem(OWN_KEY, id);
  } catch {
    return id;
  }
  return id;
}

/** Copies still being drawn: until the last is on the clipboard, what is there may be older than the editor's own copy. */
let drawing = 0;

/**
 * Write a copy to the system clipboard. Words and tables go at once. A picture takes a moment to draw, so the picture's name goes first, which also clears an older image, and the full copy replaces it. A browser without rich clipboard access keeps the plain text.
 *
 * @param pictured - the pictures' names, when the offers are pictures: what the clipboard says until they are drawn. One picture alone is also written as `image/png`.
 */
function write(plain: string, offers: Promise<Offer>[], pictured: string | null = null): void {
  const clipboard = navigator.clipboard;
  if (!clipboard) return;
  const words = (text = plain) => void clipboard.writeText(text).catch(() => {});
  if (!offers.length || typeof ClipboardItem === "undefined" || !clipboard.write) return words();
  if (pictured !== null) words(pictured);
  const all = Promise.all(offers);
  const formats: Record<string, Blob | Promise<Blob>> = {
    ...(pictured !== null && offers.length === 1 ? { "image/png": all.then((parts) => parts[0]!.png!) } : {}),
    "text/html": all.then((parts) => new Blob([parts.map((part) => part.html).join("\n")], { type: "text/html" })),
    "text/plain": new Blob([plain], { type: "text/plain" }),
  };
  drawing += 1;
  clipboard.write([new ClipboardItem(formats)]).catch(() => words()).finally(() => (drawing -= 1));
}

const pngOf = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("the browser drew no picture"))), "image/png"));

const dataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** A picture as PNG: a PNG as it is, any other kind drawn at its own size, an SVG at 450 dots an inch of the size shown. */
async function pngFrom(src: string, w: number, h: number): Promise<Blob> {
  const blob = await (await fetch(src)).blob();
  if (blob.type === "image/png") return blob;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const vector = blob.type.includes("svg") || !image.naturalWidth;
    const density = Math.min(PICTURE_DENSITY, LONGEST / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(vector ? w * density : image.naturalWidth);
    canvas.height = Math.round(vector ? h * density : image.naturalHeight);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await pngOf(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What the program a pasted figure came from said of it, from the figure's trace file; null for any other figure. */
async function originOf(token: string, value: unknown): Promise<Record<string, unknown> | null> {
  if (typeof value !== "string") return null;
  try {
    const res = await fetch(rooted(`${token}/files/${value.split("/").map(encodeURIComponent).join("/")}.trace.json`));
    const read = res.ok ? readFigureTrace(await res.json()) : null;
    return read?.ok && read.record.kind === "pasted" ? (read.record.origin ?? null) : null;
  } catch {
    return null;
  }
}

async function pictureOffer(note: ClipNote, src: string, origin: Record<string, unknown> | null = null): Promise<Offer> {
  const [w, h] = [note.w!, note.h!];
  const png = await pngFrom(src, w, h);
  const full = { ...(origin ?? {}), ...note, title: note.title ?? (origin?.title as string | undefined) ?? "" };
  return { html: clipHtml(full, pictureHtml(await dataUrl(png), w, h, full.title)), png };
}

/** A part of an element as the editor draws it on its slide (several slides are on the page at once). */
const drawn = <T extends Element>(slide: string, name: string, part: string) => document.querySelector<T>(`main [data-slide="${CSS.escape(slide)}"] [data-slot="${CSS.escape(name)}"] ${part}`);

/** A table as the slide shows it: read from the page, for one whose rows come from a file or a hook. */
function drawnTable(slide: string, name: string): string | null {
  const table = drawn<HTMLTableElement>(slide, name, "table");
  if (!table) return null;
  const rows = [...table.rows].map((row) => [...row.cells].map((cell) => cell.innerText.trim()));
  return rows.length ? tableHtml(rows[0]!, rows.slice(1)) : null;
}

const px = (pt: number) => Math.round(pt / PT_PER_PX);

/** Offer a copied element. `plain` is its plain-text form. */
export function offerElement(token: string, slide: string, pack: Pack, clip: ElementClip, plain: string): void {
  const [, , w, h] = clip.slot.box as number[];
  const note = (kind: ClipNote["kind"]): ClipNote => ({ clip: 1, from: "folio", kind, id: newCopy(), w: px(w!), h: px(h!) });
  if (isTextRole(clip.role as Role)) {
    if (typeof clip.content !== "string") return write(plain, []);
    return write(plain, [Promise.resolve({ html: clipHtml(note("text"), markupHtml(clip.content, pack.colors)) })]);
  }
  if (clip.role === "table") {
    const value = clip.content as { columns?: string[]; rows?: string[][] } | null;
    const html = value?.columns && value.rows ? tableHtml(value.columns, value.rows, pack.colors) : drawnTable(slide, clip.name);
    return write(plain, html ? [Promise.resolve({ html: clipHtml(note("table"), html) })] : []);
  }
  if (clip.content === null) return write(plain, []);
  const image = clip.role === "figure" ? drawn<HTMLImageElement>(slide, clip.name, "img") : null;
  if (clip.role === "figure" && !image) return write(plain, []);
  const picture = note("picture");
  if (image) return write(plain, [originOf(token, clip.content).then((origin) => pictureOffer(picture, image.src, origin))], clip.name);
  write(plain, [pictureOffer(picture, rooted(`${token}/slides/${slide}/picture?slot=${encodeURIComponent(clip.name)}`))], clip.name);
}

const titleOf = (spec: SlideSpec) => {
  const title = spec.elements[spec.root]?.props.title;
  return typeof title === "string" ? title.replace(/\*\*|[_^]\{|\}/g, "") : "";
};

/** Offer copied slides, each as a picture of the whole slide. */
export function offerSlides(token: string, pack: Pack | null, slides: { id: string; spec: SlideSpec }[], plain: string): void {
  const id = newCopy();
  if (!pack) return write(plain, []);
  const [w, h] = [px(pack.canvas.w), px(pack.canvas.h)];
  write(plain, slides.map((slide) => pictureOffer({ clip: 1, from: "folio", kind: "picture", id, title: titleOf(slide.spec) || slide.id, w, h }, rooted(`${token}/slides/${slide.id}/picture`))), slides.map((slide) => titleOf(slide.spec) || slide.id).join("\n"));
}
