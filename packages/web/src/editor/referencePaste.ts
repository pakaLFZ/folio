/**
 * A DOI pasted on a slide with no text being typed (spec/slides/references.md): the paper's short reference joins the slide's reference line, or starts one at the slide's foot.
 */
import { boot } from "../boot";
import { lookUpReference } from "../slide/referenceLookup";
import type { DeckStore } from "./deckState";
import { referenceOps } from "./referenceLine";
import { writeShape } from "./shapeWrites";

export async function pasteReference(store: DeckStore, doi: string): Promise<void> {
  const slide = store.get().current;
  const pack = store.get().pack ?? boot.pack ?? null;
  if (!slide || !pack) return;
  store.notify("Looking up the paper ...");
  try {
    const { markup, text } = await lookUpReference(doi);
    const spec = store.get().slides[slide]?.spec;
    if (!spec) return;
    const { name, ops } = referenceOps(pack, spec, markup);
    if (!ops.length) return store.notify("This slide already cites that paper");
    await writeShape(store, slide, name, (now) => referenceOps(pack, now, markup).ops);
    if (store.get().current === slide) store.set((s) => ({ ...s, selectedSlot: name }));
    store.notify(`Added ${text}`);
  } catch (error) {
    store.notify(`No reference added: ${(error as Error).message}`, "error");
  }
}
