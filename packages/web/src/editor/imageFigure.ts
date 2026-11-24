/**
 * An image put on a slide from the browser (spec/slides/images.md), pure
 * part: the box a new figure takes and the one-write patch that puts the
 * image's path in a figure slot.
 */
import { overridesPatch, setOverride, setSlotOp, slideLayout, type Pack, type PatchOp, type SlideSpec } from "@folio/core";
import { nextElementName } from "./elementClip";
import type { Pt } from "./shapeModel";

/** A CSS pixel is 0.75 pt. */
export const PT_PER_PX = 0.75;
/** A new figure fits within this share of the slide's width and height. */
export const FIT_SHARE = 0.8;
/** The shape of an image whose size cannot be read. */
const UNKNOWN_ASPECT = 3 / 4;

const tenth = (v: number) => Math.round(v * 10) / 10;
const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), Math.max(low, high));

/**
 * The box of a new figure: the image's size at PT_PER_PX, shrunk to fit
 * within FIT_SHARE of the slide, centred or with its top-left at a point,
 * and wholly on the slide.
 *
 * @param size - the image's pixel size; null or zero for unknown (taken as 4:3).
 * @param at - where it was asked for, pt; null centres it.
 * @returns [x, y, w, h] in pt, to 0.1 pt.
 */
export function imageBox(canvas: { w: number; h: number }, size: { w: number; h: number } | null, at: Pt | null): [number, number, number, number] {
  const known = !!size && size.w > 0 && size.h > 0;
  const natural = known ? { w: size!.w * PT_PER_PX, h: size!.h * PT_PER_PX } : { w: canvas.w, h: canvas.w * UNKNOWN_ASPECT };
  const scale = Math.min(known ? 1 : Infinity, (FIT_SHARE * canvas.w) / natural.w, (FIT_SHARE * canvas.h) / natural.h);
  const w = tenth(natural.w * scale);
  const h = tenth(natural.h * scale);
  const x = at ? at[0] : (canvas.w - w) / 2;
  const y = at ? at[1] : (canvas.h - h) / 2;
  return [tenth(clamp(x, 0, canvas.w - w)), tenth(clamp(y, 0, canvas.h - h)), w, h];
}

/** Whether a slot of the slide is a figure. */
export function isFigureSlot(pack: Pack, spec: SlideSpec, name: string | null): boolean {
  const root = spec.elements[spec.root];
  return !!name && !!root && slideLayout(pack, root.type, root.props)?.slots[name]?.role === "figure";
}

/**
 * Put an image's path on a slide: into the figure slot named, or as a new
 * added `fig:<x>` sized to the image.
 *
 * @param onto - a figure slot to replace the picture of, or null.
 * @returns the slot written and the patch (one write).
 */
export function imageFigureOps(pack: Pack, spec: SlideSpec, path: string, size: { w: number; h: number } | null, onto: string | null, at: Pt | null): { name: string; ops: PatchOp[] } {
  if (onto && isFigureSlot(pack, spec, onto)) return { name: onto, ops: [setSlotOp(spec, onto, path)] };
  const root = spec.elements[spec.root]!;
  const added = Object.keys(((root.props.overrides as { slots?: object } | undefined)?.slots ?? {}) as object);
  const name = nextElementName("fig", [...added, ...Object.keys(root.props), ...Object.keys(pack.layouts[root.type]?.slots ?? {})]);
  const slot = { role: "figure", box: imageBox(pack.canvas, size, at), fit: "fill" };
  return { name, ops: [...overridesPatch(spec, setOverride(root.props.overrides, `slots.${name}`, slot)), setSlotOp(spec, name, path)] };
}
