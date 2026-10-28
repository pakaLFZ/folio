/**
 * Speaker notes: the plain text of a slide's `note`-role text slots, read the
 * same way the rest of folio reads a slot's text. The presenter, the PPTX
 * writer and the PDF printer all call this one reader — no second source.
 */
import { plainText } from "./markup.js";
import { slideLayout } from "./overrides.js";
import { slideRoot, type SlideSpec } from "./schema.js";
import { textSlots } from "./theme.js";
import type { Pack } from "./pack.js";

/**
 * The speaker notes of one slide.
 *
 * @param pack - the deck's pack.
 * @param spec - the slide spec, or null when the file is unreadable.
 * @returns one string per filled `note`-role slot, in declaration order; the
 *   markup and list markers are stripped, so a note reads as the speaker wrote
 *   it. A slide with no note slot or no note text has no notes.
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
