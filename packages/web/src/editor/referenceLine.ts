/**
 * Where a paper's reference goes on a slide (spec/slides/references.md), pure part: the slide's reference line, and the one-write patch that adds to it or starts one.
 */
import { isTextRole, setSlotOp, slideLayout, textBoxSlot, type Box, type Pack, type PatchOp, type Role, type SlideSpec } from "@folio/core";
import { PASTE_OFFSET, pasteOps } from "./elementClip";

/** A text whose top lies below this share of the slide's height may be its reference line. */
const FOOT = 0.85;
/** The new line's box, as shares of the slide: beside a page number in the corner, one line high. */
const LINE = { x: 0.052, y: 0.943, w: 0.921, h: 0.033 };
const SIZE = 12;

const ONLY_REFERENCES = /^(?:\s|;|,|\[\d+\]|\[[^\]]+\]\(https:\/\/doi\.org\/[^)]+\))+$/;
const YEAR = /\((?:19|20)\d\d\)|\b(?:19|20)\d\d\b/;

/** The slide's reference line: a text of linked references alone, else a text at the foot that names a year, else an empty caption there. */
export function referenceLine(pack: Pack, spec: SlideSpec): string | null {
  const root = spec.elements[spec.root]!;
  const slots = Object.entries(slideLayout(pack, root.type, root.props)?.slots ?? {}).filter(([, slot]) => isTextRole(slot.role as Role));
  const words = (name: string) => (typeof root.props[name] === "string" ? (root.props[name] as string) : "");
  const atFoot = (box: unknown) => Array.isArray(box) && (box[1] as number) >= FOOT * pack.canvas.h;
  const found =
    slots.find(([name]) => ONLY_REFERENCES.test(words(name))) ??
    slots.find(([name, slot]) => atFoot(slot.box) && YEAR.test(words(name))) ??
    slots.find(([name, slot]) => atFoot(slot.box) && slot.role === "caption" && !words(name).trim());
  return found?.[0] ?? null;
}

/** The slot and the patch that put a reference on a slide; no patch when the slide has it already. */
export function referenceOps(pack: Pack, spec: SlideSpec, markup: string): { name: string; ops: PatchOp[] } {
  const root = spec.elements[spec.root]!;
  const line = referenceLine(pack, spec);
  if (line) {
    const now = typeof root.props[line] === "string" ? (root.props[line] as string).replace(/[;\s]+$/, "") : "";
    const address = /\((https:[^)]+)\)$/.exec(markup)?.[1];
    if (address && now.includes(address)) return { name: line, ops: [] };
    return { name: line, ops: [setSlotOp(spec, line, now ? `${now}; ${markup}` : markup)] };
  }
  const { w, h } = pack.canvas;
  const box: Box = [Math.round(LINE.x * w) - PASTE_OFFSET, Math.round(LINE.y * h) - PASTE_OFFSET, Math.round(LINE.w * w), Math.round(LINE.h * h)];
  const slot = textBoxSlot(pack, box, { size: SIZE });
  return pasteOps(pack, spec, { name: "text", role: String(slot.role), slot, content: markup, draft: false, pack: pack.name }, null, null);
}
