/**
 * Where a pointer is on the slide: the element under it and its point in the
 * slide's pt, for the element menu and for files dropped onto the slide.
 */
import type { Pack } from "@folio/core";
import type { Pt } from "./shapeModel";

/** The element a press or drop landed on: a shape's hit area, a text box's edge, or a slot. */
export function elementAt(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const hit = target.closest("[data-shape-hit]")?.getAttribute("data-shape-hit");
  return hit ?? target.closest("main [data-slot]")?.getAttribute("data-slot") ?? null;
}

/** A pointer position in the slide's pt. */
export function slidePoint(slide: Element, e: { clientX: number; clientY: number }, pack: Pack): Pt {
  const r = slide.getBoundingClientRect();
  return [Math.round(((e.clientX - r.left) * pack.canvas.w) / r.width), Math.round(((e.clientY - r.top) * pack.canvas.h) / r.height)];
}
