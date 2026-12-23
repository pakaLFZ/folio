/**
 * Slides that glide to their new places: whenever the order of a list of
 * equal slots changes, whoever changed it, each slide drawn moves from where
 * it stood to where it stands, and a new one fades in. The technique is FLIP
 * (First, Last, Invert, Play; Paul Lewis): the list is laid out at once and
 * only transforms are animated, so nothing is laid out twice.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

export const GLIDE_MS = 240;
export const GLIDE_EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** A slide that would come from further away than this many screens is simply there. */
const FAR_SCREENS = 1.5;

export const reducedMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface GlideItem {
  /** What the item is called for as long as it is on the screen. */
  key: string;
  /** The value of `attribute` on its element. */
  id: string;
  /** The slot it is drawn in, which a drag may move away from its place in the list. */
  slot: number;
  /** An item somebody else is moving. */
  held?: boolean;
}

/** A list whose slides are being pushed aside by hand (CSS moves them then), and where they were seen, by id, when that ended. */
export interface Pushed {
  now: boolean;
  seen?: Map<string, number>;
}

interface Before {
  pushed: boolean;
  order: string;
  slots: Map<string, number>;
  pitch: number;
  scroll: number;
}

/** How far a running glide has the element from its place now. */
function underway(el: HTMLElement, running: WeakMap<HTMLElement, Animation>): number {
  const animation = running.get(el);
  if (animation?.playState !== "running") return 0;
  const at = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
  animation.cancel();
  return at - new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
}

/**
 * Animate a list's changes of order.
 *
 * @param list - the scrolling list.
 * @param attribute - the attribute its items carry their id in.
 * @param items - the items in list order.
 * @param pitch - the distance between slots, in px.
 * @param pushed - for a list a drag pushes about: when it ends, the slides glide on from where they were seen.
 */
export function useGlide(list: RefObject<HTMLElement | null>, attribute: string, items: GlideItem[], pitch: number, pushed: Pushed = { now: false }): void {
  const before = useRef<Before | null>(null);
  const running = useRef(new WeakMap<HTMLElement, Animation>());
  useEffect(() => {
    const el = list.current;
    const on = () => void (before.current && el && (before.current.scroll = el.scrollTop));
    el?.addEventListener("scroll", on, { passive: true });
    return () => el?.removeEventListener("scroll", on);
  }, [list]);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const was = before.current;
    const order = items.map((i) => i.key).join();
    before.current = { pushed: pushed.now, order, slots: new Map(items.map((i) => [i.key, i.slot])), pitch, scroll: el.scrollTop };
    if (!was?.order || pushed.now || (was.order === order && !was.pushed) || Math.abs(was.pitch - pitch) > 0.5 || reducedMotion()) return;
    const drawn = new Map([...el.querySelectorAll<HTMLElement>(`[${attribute}]`)].map((node) => [node.getAttribute(attribute)!, node]));
    items.forEach((item, index) => {
      const node = drawn.get(item.id);
      if (!node || item.held) return;
      const shift = (item.slot - index) * pitch;
      const from = was.slots.get(item.key);
      // A new one is on top of those still leaving its place, so a quick click is on it.
      if (from === undefined) return void node.animate([{ zIndex: 1, opacity: 0, transform: `translateY(${shift}px) scale(0.92)` }, { zIndex: 1, opacity: 1, transform: `translateY(${shift}px)` }], { duration: GLIDE_MS, easing: GLIDE_EASE });
      const seen = was.pushed ? pushed.seen?.get(item.id) : undefined;
      const far = seen !== undefined ? seen - (node.offsetTop + shift - el.scrollTop) : from * pitch - was.scroll - (item.slot * pitch - el.scrollTop) + underway(node, running.current);
      if (Math.abs(far) < 1 || Math.abs(far) > el.clientHeight * FAR_SCREENS) return;
      running.current.set(node, node.animate([{ transform: `translateY(${shift + far}px)` }, { transform: `translateY(${shift}px)` }], { duration: GLIDE_MS, easing: GLIDE_EASE }));
    });
  });
}
