/**
 * The zoom rules of the scene, as values: the zoom is a factor over fit, from
 * MIN_ZOOM (a quarter of fit) to MAX_ZOOM. A plain vertical wheel zooms;
 * Shift, or a sideways wheel, pans. Every step is the same fixed factor,
 * never scaled by the speed or size of the wheel delta: a mouse notch (a
 * discrete deltaMode) is one step outright, a trackpad's continuous px
 * deltas are accumulated and spent a fixed amount at a time, and a pinch
 * accumulates the same way against its own, smaller threshold.
 */
export const MAX_ZOOM = 8;
export const MIN_ZOOM = 0.25;
export const STEP = 1.05;
const WHEEL_STEP_PX = 50;
const PINCH_STEP_PX = 10;
const LINE_PX = 16;

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  shiftKey: boolean;
}

/** How much of a step's threshold each device (wheel, pinch) has accumulated but not yet spent. */
export interface WheelAccum {
  wheel: number;
  pinch: number;
}

export const ZERO_ACCUM: WheelAccum = { wheel: 0, pinch: 0 };

export type WheelIntent = { steps: number; acc: WheelAccum } | { pan: [number, number] };

/** Keep a zoom between MIN_ZOOM and MAX_ZOOM. */
export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** A wheel's deltas in px, whatever unit the device reported. */
export function wheelPixels(e: WheelInput, pagePx: number): [number, number] {
  const unit = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? pagePx : 1;
  return [e.deltaX * unit, e.deltaY * unit];
}

/**
 * What a wheel event asks for.
 *
 * @param acc - the accumulators carried from the previous event; pass {@link ZERO_ACCUM} for the first.
 * @returns a signed step count (positive zooms in) with the accumulators to carry forward, or a pan in px.
 */
export function wheelIntent(e: WheelInput, pagePx: number, acc: WheelAccum): WheelIntent {
  const [dx, dy] = wheelPixels(e, pagePx);
  if (e.shiftKey) return { pan: [dx, dy] };
  if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) return { pan: [dx, 0] };
  if (dy === 0) return { steps: 0, acc };
  if (e.deltaMode !== 0) return { steps: dy < 0 ? 1 : -1, acc };
  const key = e.ctrlKey ? "pinch" : "wheel";
  const stepPx = e.ctrlKey ? PINCH_STEP_PX : WHEEL_STEP_PX;
  const total = acc[key] + dy;
  const spent = Math.trunc(total / stepPx);
  return { steps: -spent, acc: { ...acc, [key]: total - spent * stepPx } };
}

/** The key's zoom factor, 0 for back to fit, or null for a key that is not a zoom key. */
export function keyZoom(key: string): number | null {
  if (key === "+" || key === "=") return STEP;
  if (key === "-" || key === "_") return 1 / STEP;
  if (key === "0") return 0;
  return null;
}
