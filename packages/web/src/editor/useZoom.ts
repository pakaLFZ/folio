/**
 * Zoom and pan of the slide in the scene. The zoom is a factor over fit; the
 * pan is the scene's own scroll position, so whatever follows scrolling (the
 * comment bubble) follows the pan. The slide is redrawn at `fit * zoom`, one
 * CSS scale on the pt canvas, so line measurement never sees the zoom.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { clampZoom, keyZoom, wheelIntent, ZERO_ACCUM, STEP, type WheelAccum } from "./zoom";

type El = RefObject<HTMLElement | null>;

interface Anchor {
  u: number;
  v: number;
  x: number;
  y: number;
}

export interface Zoom {
  zoom: number;
  reset: () => void;
  /** Space is held or a pan drag is under way: the scene shows a hand. */
  grabbing: "grab" | "grabbing" | null;
}

/** True when a key press belongs to a text field or an editable slot. */
function typingIn(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(el.tagName));
}

/** The centre of the scene's free area (inside its padding), on screen. */
function sceneCentre(el: HTMLElement): [number, number] {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return [(r.left + parseFloat(cs.paddingLeft) + r.right - parseFloat(cs.paddingRight)) / 2, (r.top + parseFloat(cs.paddingTop) + r.bottom - parseFloat(cs.paddingBottom)) / 2];
}

/**
 * Zoom and pan the slide.
 *
 * @param scene - the scroll container (the scene).
 * @param sheet - the element the slide is drawn in, sized to the slide.
 * @param resetKey - any change returns to fit (the slide, the fit scale).
 */
export function useZoom(scene: El, sheet: El, resetKey: string): Zoom {
  const [zoom, setZoom] = useState(1);
  const current = useRef(1);
  const anchor = useRef<Anchor | null>(null);
  const zoomAbout = useCallback((factor: number, x: number, y: number) => {
    const r = sheet.current?.getBoundingClientRect();
    const next = clampZoom(current.current * factor);
    if (!r || !r.width || next === current.current) return;
    anchor.current = { u: (x - r.left) / r.width, v: (y - r.top) / r.height, x, y };
    current.current = next;
    setZoom(next);
  }, [sheet]);
  const reset = useCallback(() => {
    anchor.current = null;
    current.current = 1;
    setZoom(1);
  }, []);
  useLayoutEffect(reset, [resetKey, reset]);
  useLayoutEffect(() => keepAnchor(scene.current, sheet.current, anchor), [zoom, scene, sheet]);
  useWheel(scene, zoomAbout);
  useZoomKeys(scene, zoomAbout, reset);
  const shift = useShiftHand();
  const dragging = useDragPan(scene, current);
  return { zoom, reset, grabbing: dragging ? "grabbing" : zoom > 1 && shift ? "grab" : null };
}

/** After a zoom, scroll so the anchored point of the slide is back under the pointer. */
function keepAnchor(el: HTMLElement | null, sheet: HTMLElement | null, anchor: RefObject<Anchor | null>): void {
  const a = anchor.current;
  if (!el) return;
  if (!a) return void (el.scrollLeft = el.scrollTop = 0);
  anchor.current = null;
  if (!sheet) return;
  const r = sheet.getBoundingClientRect();
  el.scrollLeft += r.left + a.u * r.width - a.x;
  el.scrollTop += r.top + a.v * r.height - a.y;
}

/**
 * The wheel over the scene: zoom about the pointer, or pan; never the page.
 * Each step is the fixed factor STEP, applied at once with no easing: a
 * mouse notch is one step outright, a trackpad's small deltas accumulate
 * (held in a ref, so nothing moves once the wheel stops) and spend a step
 * every WHEEL_STEP_PX, and a pinch does the same against its own threshold.
 */
function useWheel(scene: El, zoomAbout: (factor: number, x: number, y: number) => void): void {
  const acc = useRef<WheelAccum>(ZERO_ACCUM);
  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      e.preventDefault();
      const intent = wheelIntent(e, el.clientHeight, acc.current);
      if ("pan" in intent) {
        el.scrollLeft += intent.pan[0];
        el.scrollTop += intent.pan[1];
        return;
      }
      acc.current = intent.acc;
      if (intent.steps) zoomAbout(STEP ** intent.steps, e.clientX, e.clientY);
    };
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, [scene, zoomAbout]);
}

/** `+`, `-` and `0` outside a text slot: zoom about the scene's centre, or back to fit. */
function useZoomKeys(scene: El, zoomAbout: (factor: number, x: number, y: number) => void, reset: () => void): void {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typingIn(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const factor = keyZoom(e.key);
      if (factor === null || !scene.current) return;
      e.preventDefault();
      if (factor === 0) return reset();
      zoomAbout(factor, ...sceneCentre(scene.current));
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [scene, zoomAbout, reset]);
}

/** Whether Shift is held for panning; never while the caret is in a text slot or field, where Shift extends the selection. */
function useShiftHand(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Shift" && setHeld(e.type === "keydown" && !typingIn(document.activeElement));
    const off = () => setHeld(false);
    addEventListener("keydown", on);
    addEventListener("keyup", on);
    addEventListener("blur", off);
    return () => (removeEventListener("keydown", on), removeEventListener("keyup", on), removeEventListener("blur", off));
  }, []);
  return held;
}

/** Movement past this many px on a right-button press marks it a drag, not a click. */
const PAN_CLICK_PX = 4;

/** A press that pans: left with Shift (unless the caret is in a text slot or field), middle, or right. */
function pansFrom(e: PointerEvent): boolean {
  return e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey && !typingIn(document.activeElement));
}

/**
 * Pan by dragging with the left button while Shift is held, with the middle
 * button, or with the right button (over the slide or a text slot alike,
 * without moving the caret). Caught before the slide sees the press, so no
 * region, mark or text selection starts; the scroll range keeps the slide in
 * the scene. A right-button drag that actually moved suppresses the
 * following context menu; a plain right-click, unmoved, shows it as before.
 *
 * @returns whether a drag is under way.
 */
function useDragPan(scene: El, current: RefObject<number>): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    let last: [number, number] | null = null;
    let start: [number, number] | null = null;
    let moved = false;
    const down = (e: PointerEvent) => {
      if (current.current <= 1 || !pansFrom(e)) return;
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      last = [e.clientX, e.clientY];
      start = e.button === 2 ? last : null;
      moved = false;
      setDragging(true);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > PAN_CLICK_PX) moved = true;
      el.scrollLeft -= e.clientX - last[0];
      el.scrollTop -= e.clientY - last[1];
      last = [e.clientX, e.clientY];
    };
    const up = () => ((last = null), setDragging(false));
    const swallow = (e: Event) => last && (e.preventDefault(), e.stopPropagation());
    const context = (e: Event) => {
      if (moved) e.preventDefault();
      start = null;
      moved = false;
    };
    const events: [string, EventListener, boolean][] = [["pointerdown", down as EventListener, true], ["mousedown", swallow, true], ["pointermove", move as EventListener, false], ["pointerup", up, false], ["pointercancel", up, false], ["contextmenu", context, false]];
    events.forEach(([type, fn, capture]) => el.addEventListener(type, fn, capture));
    return () => events.forEach(([type, fn, capture]) => el.removeEventListener(type, fn, capture));
  }, [scene, current]);
  return dragging;
}
