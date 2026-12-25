/** Where a comment is on its slide, read against the slide as it is now (`placeText` in core). */
import { placeText, slideLayout, slideRoot, type FolioComment } from "@folio/core";
import type { FolioApp } from "../app.js";
import type { DeckStore } from "../deckstore.js";

/**
 * A comment's place in words, for the agents that read it.
 *
 * @returns one line; without the slots when the slide or its layout cannot be read.
 */
export function commentPlace(app: FolioApp, store: DeckStore, comment: FolioComment): string {
  const pack = app.workspace.packOf(store)?.pack;
  const canvas = pack?.canvas ?? { w: 960, h: 540 };
  const spec = store.readSlide(comment.slide)?.spec;
  const root = spec ? slideRoot(spec) : null;
  const layout = root && pack ? slideLayout(pack, root.layout, root.props) : undefined;
  const slots = layout && Object.fromEntries(Object.entries(layout.slots).map(([name, slot]) => [name, { box: slot.box, empty: root!.props[name] === undefined || root!.props[name] === null || root!.props[name] === "" }]));
  return placeText(comment, canvas, slots);
}
