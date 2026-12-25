/**
 * What another program copied, put on the slide (spec/live/clipboard.md): words a text box, a table a table, a picture a figure that keeps where it came from, a paper its reference. Onto a selected element of the same kind it replaces the content, as folio's own paste does.
 */
import { parseParagraphs, slideLayout, textBoxRole, textBoxSlot, type Box, type Pack } from "@folio/core";
import { at as rooted, boot } from "../boot";
import type { DeckStore } from "./deckState";
import type { Clip, ClipNote } from "./clipFormat";
import { PASTE_OFFSET, pasteOps, sameKind, type ElementClip } from "./elementClip";
import { FIT_SHARE, imageBox, imageFigureOps, isFigureSlot, PT_PER_PX } from "./imageFigure";
import { pasteReference } from "./referencePaste";
import type { Pt } from "./shapeModel";
import { writeShape } from "./shapeWrites";

/** The width, pt, of pasted words or a table that say none. */
const DEFAULT_WIDTH = 360;
/** An average letter's width as a share of its size, for the height of a new text box. */
const LETTER_SHARE = 0.5;
const ROW_SHARE = 2;

const widthOf = (pack: Pack, note: ClipNote | null) => Math.min(FIT_SHARE * pack.canvas.w, Math.max(60, (note?.w ?? DEFAULT_WIDTH / PT_PER_PX) * PT_PER_PX));

/** A box of this size in the middle of the slide, or with its corner at a point; `pasteOps` moves an unplaced one by PASTE_OFFSET, so that is taken off here. */
function boxOf(pack: Pack, w: number, h: number, at: Pt | null): Box {
  const [x, y, bw, bh] = imageBox(pack.canvas, { w: w / PT_PER_PX, h: h / PT_PER_PX }, at);
  return at ? [x, y, bw, bh] : [x - PASTE_OFFSET, y - PASTE_OFFSET, bw, bh];
}

function textClip(pack: Pack, markup: string, note: ClipNote | null, at: Pt | null): ElementClip {
  const role = textBoxRole(pack);
  const style = pack.roles[role];
  const size = style?.size ?? 16;
  const w = widthOf(pack, note);
  const lines = parseParagraphs(markup).reduce((sum, p) => sum + Math.max(1, Math.ceil((p.runs.reduce((n, run) => n + run.text.length, 0) * size * LETTER_SHARE) / w)), 0);
  const h = Math.min(FIT_SHARE * pack.canvas.h, lines * size * (style?.lineHeight ?? 1.2) + 2);
  return { name: "text", role, slot: textBoxSlot(pack, boxOf(pack, w, h, at)), content: markup, draft: false, pack: pack.name };
}

function tableClip(pack: Pack, clip: Extract<Clip, { kind: "table" }>, at: Pt | null): ElementClip {
  const styles = Object.keys(pack.tables);
  const tableStyle = styles.includes("default") ? "default" : styles[0];
  if (!tableStyle) return textClip(pack, [clip.columns, ...clip.rows].map((row) => row.join("  ")).join("\n"), clip.note, at);
  const h = Math.min(FIT_SHARE * pack.canvas.h, (clip.rows.length + 1) * pack.tables[tableStyle]!.size * ROW_SHARE);
  return { name: "table", role: "table", slot: { role: "table", tableStyle, box: boxOf(pack, widthOf(pack, clip.note), h, at) }, content: { columns: clip.columns, rows: clip.rows }, draft: false, pack: pack.name };
}

const nameOf = (title: string, type: string) => `${title.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "picture"}.${/^image\/([a-z]+)/.exec(type)?.[1] ?? "png"}`;

/** Upload a copied picture with what its program said of it; the server answers its deck-relative path. */
async function uploadPicture(token: string, src: string, note: ClipNote): Promise<string> {
  const blob = await (await fetch(src)).blob();
  const image = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]!);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const { clip: _format, kind: _kind, id: _id, ...origin } = note;
  const headers = { "content-type": "application/json", "x-file-name": encodeURIComponent(nameOf(note.title ?? "", blob.type)) };
  const res = await fetch(rooted(`${token}/figures`), { method: "POST", headers, body: JSON.stringify({ image, origin }) });
  const body = (await res.json().catch(() => ({}))) as { path?: string; detail?: string };
  if (!res.ok || !body.path) throw new Error(body.detail ?? `upload failed (${res.status})`);
  return body.path;
}

/** Put one item on the slide; returns the slot written. */
async function place(store: DeckStore, pack: Pack, slide: string, clip: Exclude<Clip, { kind: "paper" }>, selected: string | null, at: Pt | null): Promise<string | null> {
  const spec = () => store.get().slides[slide]?.spec ?? null;
  if (clip.kind === "picture") {
    const path = await uploadPicture(store.get().token, clip.src, clip.note);
    const now = spec();
    if (!now) return null;
    const size = clip.note.w && clip.note.h ? { w: clip.note.w, h: clip.note.h } : null;
    const onto = isFigureSlot(pack, now, selected) ? selected : null;
    const { name } = imageFigureOps(pack, now, path, size, onto, at);
    await writeShape(store, slide, name, (latest) => imageFigureOps(pack, latest, path, size, onto, at).ops);
    return name;
  }
  const now = spec();
  if (!now) return null;
  const element = clip.kind === "table" ? tableClip(pack, clip, at) : textClip(pack, clip.markup, clip.note, at);
  const root = now.elements[now.root]!;
  const target = selected ? slideLayout(pack, root.type, root.props)?.slots[selected] : undefined;
  const onto = target && sameKind(element.role, target.role) ? selected : null;
  const { name } = pasteOps(pack, now, element, onto, at);
  await writeShape(store, slide, name, (latest) => pasteOps(pack, latest, element, onto, at).ops);
  return name;
}

/**
 * Put copied items on the current slide, each next one PASTE_OFFSET right and down.
 *
 * @param selected - the element pasted onto, which the first item of its kind replaces.
 * @param at - the top-left corner asked for, pt; null for the middle of the slide.
 */
export async function pasteClips(store: DeckStore, clips: Clip[], selected: string | null, at: Pt | null): Promise<void> {
  const pack = store.get().pack ?? boot.pack ?? null;
  const slide = store.get().current;
  if (!pack || !slide) return;
  let point = at;
  for (const [i, clip] of clips.entries()) {
    try {
      if (clip.kind === "paper") {
        await pasteReference(store, clip.doi);
        continue;
      }
      if (clip.kind === "picture") store.notify("Pasting picture ...");
      const name = await place(store, pack, slide, clip, i === 0 ? selected : null, point);
      if (name && store.get().current === slide) store.set((s) => ({ ...s, selectedSlot: name }));
      const step = (i + 1) * PASTE_OFFSET;
      point = at ? [at[0] + step, at[1] + step] : null;
    } catch (error) {
      return store.notify(`Not pasted: ${(error as Error).message}`, "error");
    }
  }
}
