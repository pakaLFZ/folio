/**
 * `deck.json`: a deck's name, its pack and its slide order.
 *
 * `id` is random and created once; the URL token is derived from it, so a
 * renamed or moved deck keeps its address.
 */
import { z } from "zod";

export const deckSchema = z.object({
  id: z.string().min(8),
  title: z.string(),
  template: z.string(),
  order: z.array(z.string()).default([]),
});
export type Deck = z.infer<typeof deckSchema>;

/**
 * The slide ids of a deck in presentation order.
 *
 * @param deck - the parsed `deck.json`.
 * @param present - ids of the slide files that exist.
 * @returns `order` filtered to existing files, followed by any existing slide
 *   that `order` does not list, sorted by id, so a slide written by a worker
 *   before the order was updated still shows.
 */
export function slideOrder(deck: Deck, present: Iterable<string>): string[] {
  const exists = new Set(present);
  const ordered = deck.order.filter((id) => exists.has(id));
  const listed = new Set(ordered);
  const rest = [...exists].filter((id) => !listed.has(id)).sort();
  return [...ordered, ...rest];
}

/**
 * Move one slide to a new position.
 *
 * @param order - the current order.
 * @param id - the slide to move.
 * @param index - its new position, clamped to the list.
 * @returns a new order; unchanged when `id` is not in it.
 */
export function moveSlide(order: string[], id: string, index: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) return order;
  const rest = order.filter((x) => x !== id);
  const at = Math.max(0, Math.min(index, rest.length));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}
