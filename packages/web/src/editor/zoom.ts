/**
 * The zoom rules of the scene, as values: the zoom is a factor over fit, from
 * 1 (fit) to MAX_ZOOM. A plain vertical wheel zooms; Shift, or a sideways
 * wheel, pans.
 */
export const MAX_ZOOM = 8;
export const KEY_STEP = 1.25;
const WHEEL_RATE = 0.002;
const PINCH_RATE = 0.01;
const LINE_PX = 16;

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  shiftKey: boolean;
}

export type WheelIntent = { zoom: number } | { pan: [number, number] };

/** Keep a zoom between fit and MAX_ZOOM. */
export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(1, zoom));
}

/** A wheel's deltas in px, whatever unit the device reported. */
export function wheelPixels(e: WheelInput, pagePx: number): [number, number] {
  const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pagePx : 1;
  return [e.deltaX * unit, e.deltaY * unit];
}

/**
 * What a wheel event asks for.
 *
 * @returns a zoom factor, or a pan in px.
 */
export function wheelIntent(e: WheelInput, pagePx: number): WheelIntent {
  const [dx, dy] = wheelPixels(e, pagePx);
  if (e.shiftKey) return { pan: [dx, dy] };
  if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) return { pan: [dx, 0] };
  return { zoom: Math.exp(-dy * (e.ctrlKey ? PINCH_RATE : WHEEL_RATE)) };
}

/** The key's zoom factor, 0 for back to fit, or null for a key that is not a zoom key. */
export function keyZoom(key: string): number | null {
  if (key === "+" || key === "=") return KEY_STEP;
  if (key === "-" || key === "_") return 1 / KEY_STEP;
  if (key === "0") return 0;
  return null;
}
