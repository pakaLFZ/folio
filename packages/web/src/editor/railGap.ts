/**
 * The rail as a list of equal slots while a stack of slides is held over it:
 * the other slides close up in deck order and one slot opens where the stack
 * would land, however many slides it carries.
 */
import { moveSlides } from "@folio/core";

/** The order without the dragged slides. */
const rest = (order: string[], moving: string[]) => order.filter((id) => !moving.includes(id));

/**
 * The slot each slide stands in while the open slot is at `gap`.
 *
 * @param gap - 0 is above every other slide, `order.length - moving.length` after them.
 */
export function dragSlots(order: string[], moving: string[], gap: number): Map<string, number> {
  const slots = new Map<string, number>();
  rest(order, moving).forEach((id, i) => slots.set(id, i < gap ? i : i + 1));
  moving.forEach((id) => slots.set(id, gap));
  return slots;
}

/** The page number a slide standing in a slot would have if the stack were let go now. */
export const numberAt = (slot: number, gap: number, moving: number): number => (slot < gap ? slot + 1 : slot + moving);

/** The gap where the group stands before it moves: in front of the slide that followed its first member. */
export function homeGap(order: string[], moving: string[]): number {
  const first = order.findIndex((id) => moving.includes(id));
  return first < 0 ? 0 : order.slice(0, first).filter((id) => !moving.includes(id)).length;
}

/** The gap for a stack held over a slot. */
export const gapAt = (slot: number, count: number, moving: number): number => Math.max(0, Math.min(count - moving, slot));

/**
 * Where a group dropped in a gap lands.
 *
 * @returns the slide it lands in front of (null for the end), or undefined
 *   when the order would not change.
 */
export function gapLanding(order: string[], moving: string[], gap: number): string | null | undefined {
  const before = rest(order, moving)[gap] ?? null;
  const after = moveSlides(order, moving, before);
  return after && after.join() !== order.join() ? before : undefined;
}

/** Whether a slot is within `reach` slots of a span of slots. */
export const nearSpan = (slot: number, from: number, to: number, reach: number) => slot >= from - reach && slot <= to + reach;

/** The slides drawn as cards of the stack, the grabbed one in front, then its neighbours in the selection. */
export function stackCards(ids: string[], grabbed: string, most: number): string[] {
  const at = ids.indexOf(grabbed);
  return [grabbed, ...ids.slice(at + 1), ...ids.slice(0, at).reverse()].slice(0, most);
}
