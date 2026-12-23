/**
 * The comment input at the pointer (spec/comments/region-comments.md, "Start
 * by typing"): with the Region tool chosen and nothing drafted, the bar goes
 * where the pointer goes over the slides and holds the caret, so typing is
 * enough to start a comment on what the pointer is at.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { slideLayout, type Box, type Pack } from "@folio/core";
import type { SlideRecord } from "../boot";
import { besideCursor, inItsBox } from "./bubblePlace";
import { topmostSlotAt } from "./Sketch";

/** What a comment started by typing is about: the slide and canvas point under the pointer, and the slot there, if any. */
export interface Spot {
  slide: string;
  point: [number, number];
  region: Box | null;
}

/** The slide drawn under a point of the window, when nothing of the chrome covers it. */
function slideUnder(x: number, y: number): HTMLElement | null {
  if (!document.elementFromPoint(x, y)?.closest("main")) return null;
  return (document.elementsFromPoint(x, y).find((el) => el.matches("main .folio-slide[data-slide]")) as HTMLElement | undefined) ?? null;
}

/** Whether the caret is in a text field other than the bar's own. */
function typingElsewhere(bar: HTMLElement): boolean {
  const el = document.activeElement;
  return el instanceof HTMLElement && !bar.contains(el) && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** The pointer's last place in the window, kept from before the bar is shown: a tool chosen by its key has had no move yet. */
export function usePointer(): RefObject<{ x: number; y: number }> {
  const at = useRef({ x: -1, y: -1 });
  useEffect(() => {
    const on = (e: PointerEvent) => void (at.current = { x: e.clientX, y: e.clientY });
    addEventListener("pointermove", on, true);
    return () => removeEventListener("pointermove", on, true);
  }, []);
  return at;
}

/**
 * Keep the bar beside the pointer while `on`: hidden off the slides and while
 * a button is held (a region being drawn), the caret in it whenever it shows.
 * It moves by its own style, not through React, so it keeps up with the pointer.
 */
export function useFollowPointer(ref: RefObject<HTMLElement | null>, on: boolean, pointer: RefObject<{ x: number; y: number }>): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const place = (held: boolean) => {
      const { x, y } = pointer.current;
      const shown = !held && !!slideUnder(x, y);
      const was = el.style.visibility === "visible";
      el.style.visibility = shown ? "visible" : "hidden";
      if (!shown) return;
      const at = inItsBox(el, besideCursor({ x, y }, { w: el.offsetWidth, h: el.offsetHeight }, { w: innerWidth, h: innerHeight }));
      el.style.left = `${at.x}px`;
      el.style.top = `${at.y}px`;
      if (!was && !typingElsewhere(el)) el.querySelector("textarea")?.focus({ preventScroll: true });
    };
    const move = (e: PointerEvent) => ((pointer.current = { x: e.clientX, y: e.clientY }), place((e.buttons & 1) === 1));
    const scroll = () => place(false);
    place(false);
    for (const type of ["pointermove", "pointerdown", "pointerup"] as const) addEventListener(type, move, true);
    addEventListener("scroll", scroll, true);
    return () => {
      for (const type of ["pointermove", "pointerdown", "pointerup"] as const) removeEventListener(type, move, true);
      removeEventListener("scroll", scroll, true);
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
  const el = slideUnder(x, y);
  const slide = el?.dataset.slide;
  if (!el || !slide) return null;
  const r = el.getBoundingClientRect();
  const k = pack.canvas.w / r.width;
  const point: [number, number] = [(x - r.left) * k, (y - r.top) * k];
  const spec = slides[slide]?.spec;
  const root = spec?.elements[spec.root];
  const layout = root && slideLayout(pack, root.type, root.props);
  const slot = layout && topmostSlotAt(layout, point);
  return { slide, point, region: slot ? ([...slot.box] as Box) : null };
}
