/**
 * Pure coordinate math for the editor's canvas layers: turning a pointer's
 * client px into canvas pt through the layer's screen transform, and reading
 * one screen px back in pt. The slide model rounds the box a drag leaves to
 * 0.1 pt (`shapeModel.ts` `tenth`); the pointer itself is kept at full float
 * precision, so a drag's delta is never quantized before the model uses it.
 * This module is DOM-free (a matrix is the same six numbers `DOMMatrix`
 * exposes), so it is unit-testable.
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
