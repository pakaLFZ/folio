/**
 * Preset geometry for a rectangle that may have rounded corners
 * (spec/slides/pptx-export.md, "Rounded corners keep their size").
 */
import type { Box } from "@folio/core";
import { emu } from "./parts.js";

/** The largest `adj` a `roundRect` takes: a corner of half the short side. */
export const MAX_CORNER_ADJ = 50000;

/**
 * A `roundRect`'s `adj` for a corner radius on a box.
 *
 * @param radius - the corner radius, pt.
 * @param width - the shape's width, pt.
 * @param height - the shape's height, pt.
 * @returns radius / min(width, height) x 100000, all three in EMU, rounded and
 *   clamped to 0..50000; 0 for no radius or a box with no short side.
 *   Example: cornerAdj(4, 400, 80) is 5000.
 */
export function cornerAdj(radius: number, width: number, height: number): number {
  const short = Math.min(emu(width), emu(height));
  if (!(radius > 0) || !(short > 0)) return 0;
  return Math.min(MAX_CORNER_ADJ, Math.round((emu(radius) / short) * 100000));
}

/**
 * The `<a:prstGeom>` of a box with rounded corners.
 *
 * @param radius - the corner radius, pt.
 * @param box - the shape's box, pt, as written in its `xfrm`.
 * @returns a `roundRect` with its `adj` written out when the corner is
 *   above 0, else a plain `rect`. PowerPoint's default `adj` (16667) is never
 *   relied on.
 */
export function roundRectGeometry(radius: number, box: Box): string {
  const adj = cornerAdj(radius, box[2], box[3]);
  return adj > 0
    ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst></a:prstGeom>`
    : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
}

/**
 * The box an SVG shape is drawn on: the slot box shrunk by half the stroke
 * width on every side, as the editor's `ShapeSlot` insets its rect and
 * ellipse so the stroke's outer edge lands on the slot box.
 *
 * @param box - the slot box, pt.
 * @param strokeWidth - the stroke width, pt.
 * @returns the inset box; width and height never below 0.
 */
export function strokeInsetBox(box: Box, strokeWidth: number): Box {
  const half = Math.max(0, strokeWidth) / 2;
  return [box[0] + half, box[1] + half, Math.max(0, box[2] - 2 * half), Math.max(0, box[3] - 2 * half)];
}
