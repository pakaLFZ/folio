/**
 * Images pasted or dropped onto the slide in Edit (spec/slides/images.md):
 * the bytes go to the server, which saves them under the deck's `fig/`, and
 * the returned path is written into the selected figure or a new `fig:<x>`
 * in one revision-checked write. A paste carrying an image file wins over
 * folio's own copy; Ctrl+V's element and slide paste wait for the paste
 * event to say whether it carried one.
 */
import { doiIn } from "@folio/core";
import { useEffect } from "react";
import { boot, at as rooted } from "../boot";
import type { DeckState, DeckStore } from "./deckState";
import { elementAt, slidePoint } from "./elementGeometry";
import { imageFigureOps, isFigureSlot } from "./imageFigure";
import { clipsIn, loneTable } from "./clipFormat";
import { isOwnCopy } from "./clipOffer";
import { pasteClips } from "./clipPaste";
import { pasteReference } from "./referencePaste";
import { PASTE_OFFSET } from "./elementClip";
import type { Pt } from "./shapeModel";
import { writeShape } from "./shapeWrites";

/** How long a Ctrl+V waits for its paste event before pasting folio's copy (a browser that fires none). */
const PASTE_EVENT_WAIT_MS = 100;

let waiting: { run: () => void; timer: number } | null = null;

/** Run folio's own paste for a Ctrl+V unless its paste event carries an image. */
export function unlessImagePasted(run: () => void): void {
  if (waiting) clearTimeout(waiting.timer);
  const timer = window.setTimeout(() => ((waiting = null), run()), PASTE_EVENT_WAIT_MS);
  waiting = { run, timer };
}

/** The image files a paste or drop carries. */
export function imageFiles(data: DataTransfer | null): File[] {
  const files: File[] = [];
  for (const item of data?.items ?? []) {
    const file = item.kind === "file" ? item.getAsFile() : null;
    if (file && (file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name))) files.push(file);
  }
  return files;
}

/** The image's pixel size, or null when the browser cannot read one (an SVG without a size). */
async function pixelSize(file: File): Promise<{ w: number; h: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth, h: img.naturalHeight } : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Upload an image into the deck; the server answers its deck-relative path. */
async function upload(token: string, file: File): Promise<string> {
  const headers = { "content-type": file.type || "application/octet-stream", "x-file-name": encodeURIComponent(file.name) };
  const res = await fetch(rooted(`${token}/figures`), { method: "POST", headers, body: file });
  const body = (await res.json().catch(() => ({}))) as { path?: string; detail?: string };
  if (!res.ok || !body.path) throw new Error(body.detail ?? `upload failed (${res.status})`);
  return body.path;
}

/**
 * Put images on the current slide: the first onto a figure slot when one is
 * named, the rest (or all) as new figures, each 12 pt along from the last.
 *
 * @param onto - a figure slot to replace the picture of, or null.
 * @param at - the top-left of the first new figure, pt; null centres it.
 */
export async function putImages(store: DeckStore, files: File[], onto: string | null, at: Pt | null): Promise<void> {
  const s = store.get();
  const pack = s.pack ?? boot.pack ?? null;
  const slide = s.current;
  if (!pack || !slide || !files.length) return;
  store.notify(files.length > 1 ? `Pasting ${files.length} images ...` : "Pasting image ...");
  let place = at;
  for (const [i, file] of files.entries()) {
    try {
      const [path, size] = await Promise.all([upload(s.token, file), pixelSize(file)]);
      const target = i === 0 ? onto : null;
      const spec = store.get().slides[slide]?.spec;
      if (!spec) return;
      const { name } = imageFigureOps(pack, spec, path, size, target, place);
      await writeShape(store, slide, name, (now) => imageFigureOps(pack, now, path, size, target, place).ops);
      store.set((x) => ({ ...x, selectedSlot: name }));
      if (place) place = [place[0] + PASTE_OFFSET, place[1] + PASTE_OFFSET];
    } catch (error) {
      return store.notify(`Image not pasted: ${(error as Error).message}`, "error");
    }
  }
}

/** The figure slot an image lands on: the selected one, when it is a figure. */
export function selectedFigure(s: DeckState): string | null {
  const pack = s.pack ?? boot.pack ?? null;
  const spec = s.current ? s.slides[s.current]?.spec : null;
  return pack && spec && isFigureSlot(pack, spec, s.selectedSlot) ? s.selectedSlot : null;
}

/** Whether an event belongs to text entry, a menu or a dialog, where a paste keeps its own meaning. */
function textTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName) || !!target.closest('[role="menu"],[role="dialog"]');
}

/**
 * A paste in Edit, outside text: what another program copied (clipFormat.ts), an image, a paper's DOI or a table is put on the slide; folio's own copy, or anything else, is left to the Ctrl+V that waited.
 */
function onPaste(store: DeckStore, e: ClipboardEvent): void {
  const pending = waiting;
  if (pending) clearTimeout(pending.timer);
  waiting = null;
  if (store.get().mode !== "edit" || textTarget(e.target)) return pending?.run();
  const html = e.clipboardData?.getData("text/html") ?? "";
  if (isOwnCopy(html)) return pending?.run();
  const clips = clipsIn(html);
  const files = clips.length ? [] : imageFiles(e.clipboardData);
  const doi = clips.length || files.length ? null : doiIn(e.clipboardData?.getData("text/plain") ?? "");
  const table = clips.length || files.length || doi ? null : loneTable(html);
  if (!clips.length && !files.length && !doi && !table) return pending?.run();
  e.preventDefault();
  if (doi) return void pasteReference(store, doi);
  if (files.length) return void putImages(store, files, selectedFigure(store.get()), null);
  void pasteClips(store, table ? [table] : clips, store.get().selectedSlot, null);
}

/** Safari offers a paste outside a text field only to a page that asks for it here. */
function allowPaste(store: DeckStore, e: Event): void {
  if (store.get().mode === "edit" && !textTarget(e.target)) e.preventDefault();
}

/** Whether a drag over the page carries files onto the slide in Edit: inside the slide's rectangle, whichever overlay is on top. */
function filesOverSlide(store: DeckStore, e: DragEvent): boolean {
  const r = document.querySelector("main [data-current] .folio-slide")?.getBoundingClientRect();
  const inMain = e.target instanceof Element && !!e.target.closest("main");
  const onSlide = !!r && inMain && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  return store.get().mode === "edit" && onSlide && !e.defaultPrevented && !!e.dataTransfer?.types.includes("Files");
}

/** A drop: onto a figure slot it replaces the picture, elsewhere it adds figures at the drop point. */
function onDrop(store: DeckStore, e: DragEvent): void {
  if (!filesOverSlide(store, e)) return;
  e.preventDefault();
  const s = store.get();
  const pack = s.pack ?? boot.pack ?? null;
  const slide = document.querySelector("main [data-current] .folio-slide");
  const files = imageFiles(e.dataTransfer);
  if (!pack || !slide) return;
  if (!files.length) return store.notify("Only images can be dropped onto a slide", "error");
  const over = elementAt(e.target);
  const spec = s.current ? s.slides[s.current]?.spec : null;
  const onto = spec && isFigureSlot(pack, spec, over) ? over : null;
  void putImages(store, files, onto, onto ? null : slidePoint(slide, e, pack));
}

/** Bind image paste and drop for the editor. */
export function useImagePaste(store: DeckStore): void {
  useEffect(() => {
    const paste = (e: ClipboardEvent) => onPaste(store, e);
    const before = (e: Event) => allowPaste(store, e);
    const over = (e: DragEvent) => filesOverSlide(store, e) && (e.preventDefault(), (e.dataTransfer!.dropEffect = "copy"));
    const drop = (e: DragEvent) => onDrop(store, e);
    addEventListener("beforepaste", before);
    addEventListener("paste", paste);
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    return () => (removeEventListener("beforepaste", before), removeEventListener("paste", paste), removeEventListener("dragover", over), removeEventListener("drop", drop));
  }, [store]);
}

/** What the system clipboard holds, read for the element menu's Paste; empty where the browser refuses. */
export async function readClipboard(): Promise<{ html: string; plain: string; image: File | null }> {
  const found = { html: "", plain: "", image: null as File | null };
  try {
    for (const item of await navigator.clipboard.read()) {
      if (item.types.includes("text/html")) found.html ||= await (await item.getType("text/html")).text();
      if (item.types.includes("text/plain")) found.plain ||= await (await item.getType("text/plain")).text();
      const type = item.types.find((t) => t.startsWith("image/"));
      if (type) found.image ??= new File([await item.getType(type)], `image.${type.slice(6).replace("svg+xml", "svg").replace("jpeg", "jpg")}`, { type });
    }
  } catch {
    return found;
  }
  return found;
}
