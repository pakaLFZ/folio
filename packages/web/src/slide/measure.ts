/**
 * The DOM line measurer: one routine used by the live view, `folio check` and
 * `folio pdf`. The line height of every text style is fixed, and sub- and
 * superscripts take no line height, so a slot's line count is its laid-out
 * text height divided by the line pitch.
 */
import type { MeasuredSlot } from "@folio/core";

export const PX_PER_PT = 4 / 3;

/**
 * Measure one text slot.
 *
 * @param slot - the slot name.
 * @param text - the element that holds the laid-out text.
 * @param box - the slot's box element (unscaled layout size is read).
 * @param pitchPt - the role's line pitch in pt.
 * @returns line count and how far a non-wrapping line runs past the box, in pt.
 */
export function measureText(slot: string, text: HTMLElement, box: HTMLElement, pitchPt: number): MeasuredSlot {
  const heightPt = text.offsetHeight / PX_PER_PT;
  const lines = text.textContent ? Math.max(1, Math.round(heightPt / pitchPt)) : 0;
  const overPx = text.scrollWidth - box.clientWidth;
  return { slot, lines, overPt: Math.max(0, overPx / PX_PER_PT) };
}
