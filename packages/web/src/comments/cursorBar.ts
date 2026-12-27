/**
 * The comment input at the pointer (spec/comments/region-comments.md, "Start
 * by typing"): with the Region tool chosen and nothing drafted, the bar goes
 * where the pointer goes over the slides and holds the caret, so typing is
 * enough to start a comment on what the pointer is at. Beside or between the
 * pages it is the nearest one; over the chrome it stays at its last place on
 * them. It keeps its place beside the pointer while a region is dragged, too.
 * With the pen, the rectangle or the arrow it comes with the first letter.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { slideLayout, type Box, type Pack } from "@folio/core";
import type { SlideRecord } from "../boot";
import { besideCursor, inItsBox } from "./bubblePlace";
import { topmostSlotAt } from "./Sketch";

/** What a comment started by typing is about: the slide and canvas point under the pointer, and the slot there, if any. */
export interface Spot {
  slide: string;
  point: [number, number];
  region: Box | null;
  /** Whether the point is on the slide, not beside it. */
  on: boolean;
}

/** How far a point is from a rectangle; 0 inside it. */
export const distanceTo = (r: Pick<DOMRect, "left" | "top" | "right" | "bottom">, x: number, y: number): number => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

/** The slide at a point of the window: the one drawn under it, else the nearest page of the column; null where the chrome covers the scene. */
function slideAt(x: number, y: number): HTMLElement | null {
  if (!document.elementFromPoint(x, y)?.closest("main")) return null;
  const pages = [...document.querySelectorAll<HTMLElement>("main .folio-slide[data-slide]")].map((el) => ({ el, far: distanceTo(el.getBoundingClientRect(), x, y) }));
  return pages.reduce<(typeof pages)[number] | null>((best, page) => (best && best.far <= page.far ? best : page), null)?.el ?? null;
}

/** Whether the caret is in a text field other than the bar's own. The panel's empty "New comment" field is no other: the bar over the slide says the same, on the page meant. */
function typingElsewhere(bar: HTMLElement): boolean {
  const el = document.activeElement;
  if (el instanceof HTMLTextAreaElement && !el.value && el.closest('[data-chrome="comment-input"]')) return false;
  return el instanceof HTMLElement && !bar.contains(el) && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** Whether a pointer event is over the pages, or belongs to a drag begun on them. */
const overPages = (e: PointerEvent): boolean => e.target instanceof Element && !!e.target.closest("main");

/** The pointer's last place on the pages, kept from before the bar is shown: a tool chosen by its key has had no move yet. */
export function usePointer(): RefObject<{ x: number; y: number }> {
  const at = useRef({ x: -1, y: -1 });
  useEffect(() => {
    const on = (e: PointerEvent) => void (overPages(e) && (at.current = { x: e.clientX, y: e.clientY }));
    addEventListener("pointermove", on, true);
    return () => removeEventListener("pointermove", on, true);
  }, []);
  return at;
}

/**
 * Keep the bar beside the pointer while `on`, the caret in it from when it
 * shows. It moves by its own style in the pointer's own event, not through
 * React, so it is never behind.
 */
export function useFollowPointer(ref: RefObject<HTMLElement | null>, on: boolean, pointer: RefObject<{ x: number; y: number }>): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const place = () => {
      const { x, y } = pointer.current;
      const shown = x >= 0;
      const was = el.style.visibility === "visible";
      el.style.visibility = shown ? "visible" : "hidden";
      if (!shown) return;
      const at = inItsBox(el, besideCursor({ x, y }, { w: el.offsetWidth, h: el.offsetHeight }, { w: innerWidth, h: innerHeight }));
      el.style.left = `${at.x}px`;
      el.style.top = `${at.y}px`;
      if (!was && !typingElsewhere(el)) el.querySelector("textarea")?.focus({ preventScroll: true });
    };
    const move = (e: PointerEvent) => {
      if (!overPages(e)) return;
      pointer.current = { x: e.clientX, y: e.clientY };
      place();
    };
    place();
    for (const type of ["pointermove", "pointerdown", "pointerup"] as const) addEventListener(type, move, true);
    return () => {
      for (const type of ["pointermove", "pointerdown", "pointerup"] as const) removeEventListener(type, move, true);
      for (const name of ["visibility", "left", "top"]) el.style.removeProperty(name);
    };
  }, [ref, on, pointer]);
}

/**
 * What the pointer is at now.
 *
 * @param slides - the loaded slides, for the slots of the one under the pointer.
 * @returns the spot, or null off the slides.
 */
export function spotAt({ x, y }: { x: number; y: number }, slides: Record<string, SlideRecord>, pack: Pack): Spot | null {
  const el = slideAt(x, y);
  const slide = el?.dataset.slide;
  if (!el || !slide) return null;
  const r = el.getBoundingClientRect();
  const k = pack.canvas.w / r.width;
  const point: [number, number] = [(x - r.left) * k, (y - r.top) * k];
  const spec = slides[slide]?.spec;
  const root = spec?.elements[spec.root];
  const layout = root && slideLayout(pack, root.type, root.props);
  const slot = layout && topmostSlotAt(layout, point);
  const on = point[0] >= 0 && point[1] >= 0 && point[0] <= pack.canvas.w && point[1] <= pack.canvas.h;
  return { slide, point, on, region: slot ? ([...slot.box] as Box) : null };
}

/** Whether a key press writes a letter; 229 is an input method's, before its word has begun. */
const writes = (e: KeyboardEvent): boolean => !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " " && (e.key.length === 1 || e.keyCode === 229);

/**
 * With a drawing tool on and nothing drafted, the first letter opens the bar
 * at the pointer. The bar is there and has the caret before the press is
 * over, so the letter goes into it.
 *
 * @param on - whether such a tool waits.
 * @param open - shows the bar and gives it the caret, at once.
 */
export function useFirstLetter(on: boolean, open: () => void): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    if (!on) return;
    const press = (e: KeyboardEvent) => {
      const el = e.target;
      const elsewhere = el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || !!el.closest('[role="menu"],[role="dialog"]'));
      if (elsewhere || !writes(e)) return;
      e.stopImmediatePropagation();
      latest.current();
    };
    addEventListener("keydown", press, true);
    return () => removeEventListener("keydown", press, true);
  }, [on]);
}

/** Whether a region is being dragged now, with the Region tool on. */
export function useRegionDrag(on: boolean): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!on) return setDragging(false);
    const down = (e: PointerEvent) => e.button === 0 && e.target instanceof Element && e.target.closest("[data-sketch-input]") && setDragging(true);
    const up = () => setDragging(false);
    addEventListener("pointerdown", down, true);
    for (const type of ["pointerup", "pointercancel"] as const) addEventListener(type, up);
    return () => {
      removeEventListener("pointerdown", down, true);
      for (const type of ["pointerup", "pointercancel"] as const) removeEventListener(type, up);
    };
  }, [on]);
  return dragging;
}
