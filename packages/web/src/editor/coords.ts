/**
 * Pure coordinate math for the editor's canvas layers: turning a pointer's
 * client px into canvas pt and reading one screen px back in pt. The slide
 * model rounds the box a drag leaves to 0.1 pt (`shapeModel.ts` `tenth`); the
 * pointer itself is kept at full float precision, so a drag's delta is never
 * quantized before the model uses it. This module is DOM-free (a matrix is
 * the same six numbers `DOMMatrix` exposes, and a rectangle is four numbers),
 * so it is unit-testable.
 *
 * Two routes exist. The rect route (`clientToCanvasByRect`, `unitByRect`) is
 * the one the layers use: it maps through the element's bounding rectangle
 * and its viewBox, both CSS px, so the device pixel ratio (Windows 125%/150%
 * scaling, Retina) and browser zoom never enter — `getBoundingClientRect()`
 * and `clientX`/`clientY` are always CSS px, unlike `getScreenCTM()`, whose
 * matrix scale and translation can carry the device pixel ratio in some
 * browsers and would then disagree with the CSS px the pointer reports. The
 * matrix route (`clientToCanvas`, `unitFor`) stays for callers that already
 * hold a screen transform.
 */
import type { Pt } from "./shapeModel";

/** A 2D affine matrix in the `DOMMatrix` field layout (no DOM here). */
export interface Affine2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

/** Invert an affine matrix; the identity when it is singular. */
export function invertAffine(m: Affine2D): Affine2D {
  const det = m.a * m.d - m.b * m.c;
  if (det === 0) return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  return {
    a: m.d / det,
    b: -m.b / det,
    c: -m.c / det,
    d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det,
    f: (m.b * m.e - m.a * m.f) / det,
  };
}

/** Apply an affine matrix to a point. */
export function applyAffine(m: Affine2D, x: number, y: number): [number, number] {
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

/**
 * A pointer's client px turned into canvas pt, at full precision. The screen
 * transform carries zoom and pan, so the point lands on the same pt whatever
 * the zoom; nothing is rounded here, because the model rounds the box, not
 * the pointer feeding it.
 */
export function clientToCanvas(m: Affine2D, x: number, y: number): Pt {
  return applyAffine(invertAffine(m), x, y);
}

/**
 * One screen px in canvas pt: the x-axis scale of a matrix that maps canvas pt
 * to screen px. The canvas layers scale uniformly and never rotate, so the
 * length of the x basis vector is that scale.
 */
export function unitFor(m: Affine2D): number {
  const scale = Math.hypot(m.a, m.b);
  return scale ? 1 / scale : 0;
}

/** A rectangle on screen in CSS px, and the viewBox it maps to in pt. */
export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A pointer's client px turned into canvas pt through the element's
 * on-screen rectangle and its viewBox. The layer scales uniformly and never
 * rotates, so the two axes share one scale: viewBox width over the on-screen
 * width. Nothing is rounded here; the model rounds the box a drag leaves, not
 * the pointer feeding it.
 */
export function clientToCanvasByRect(rect: ScreenRect, vb: { width: number; height: number }, clientX: number, clientY: number): Pt {
  const sx = rect.width ? vb.width / rect.width : 0;
  const sy = rect.height ? vb.height / rect.height : 0;
  return [(clientX - rect.left) * sx, (clientY - rect.top) * sy];
}

/** One screen px in canvas pt, from the layer's on-screen width and its viewBox width. */
export function unitByRect(rectWidth: number, vbWidth: number): number {
  return rectWidth ? vbWidth / rectWidth : 0;
}
