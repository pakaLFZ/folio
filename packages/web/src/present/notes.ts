/**
 * Speaker notes for the presenter: the plain text of a slide's `note`-role
 * text slots, read the same way the rest of folio reads a slot's text.
 */
import { plainText, slideLayout, slideRoot, textSlots, type Pack, type SlideSpec } from "@folio/core";

/**
 * The speaker notes of one slide.
 *
 * @param pack - the deck's pack.
 * @param spec - the slide spec, or null when the file is unreadable.
 * @returns one string per filled `note`-role slot, in declaration order; the
 *   markup and list markers are stripped, so a note reads as the speaker wrote
 *   it.
 */
export function speakerNotes(pack: Pack, spec: SlideSpec | null): string[] {
  if (!spec) return [];
  const root = slideRoot(spec);
  if (!root) return [];
  const layout = slideLayout(pack, root.layout, root.props);
  if (!layout) return [];
  return textSlots(pack, layout)
    .filter((t) => t.slot.role === "note")
    .flatMap((t) => {
      const value = root.props[t.name];
      return typeof value === "string" && value.trim() !== "" ? [plainText(value)] : [];
    });
}
