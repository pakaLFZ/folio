/**
 * Overflow: compare the line counts measured in the rendered DOM with each text
 * slot's limit. The measurement itself is done by the browser renderer; this
 * module only turns numbers into warnings, so preview, check and pdf agree.
 */
import { makeWarning, type FolioWarning } from "./warnings.js";

/** One text slot as measured by the renderer. */
export interface MeasuredSlot {
  slot: string;
  lines: number;
  overPt: number;
}

/** One text slot's limit, from `textSlots()`. */
export interface SlotLimit {
  slot: string;
  limit: number;
  size: number;
  wrap: boolean;
}

/**
 * Warnings for slots that hold more lines than allowed, or run past a
 * non-wrapping box's width.
 *
 * @param where - deck and slide id of the measured slide.
 * @param measured - the renderer's measurement of each text slot.
 * @param limits - the layout's limits for the same slots.
 * @param at - the time of the measurement (ISO).
 * @returns FOLIO-OVF-001 per slot over its line limit and FOLIO-OVF-002 per
 *   non-wrapping slot whose text is wider than its box. Slots without a limit
 *   are ignored.
 */
export function overflowWarnings(where: { deck: string; slide: string }, measured: MeasuredSlot[], limits: SlotLimit[], at: string): FolioWarning[] {
  const bySlot = new Map(limits.map((l) => [l.slot, l]));
  const out: FolioWarning[] = [];
  for (const m of measured) {
    const limit = bySlot.get(m.slot);
    if (!limit) continue;
    const location = { ...where, slot: m.slot };
    if (m.lines > limit.limit) {
      out.push(makeWarning("FOLIO-OVF-001", location, { slot: m.slot, lines: m.lines, pt: limit.size, limit: limit.limit }, { at, fix: { description: `Shorten the text of ${m.slot} to ${limit.limit} line${limit.limit === 1 ? "" : "s"}.`, applicability: "review" } }));
    }
    if (!limit.wrap && m.overPt > 0.5) {
      out.push(makeWarning("FOLIO-OVF-002", location, { slot: m.slot, overPt: Math.round(m.overPt * 10) / 10 }, { at }));
    }
  }
  return out;
}
