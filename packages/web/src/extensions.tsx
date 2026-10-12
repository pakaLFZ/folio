/**
 * The services that plug into the editor. Each later step adds its piece here.
 */
import type { EditorExtensions } from "./editor/DeckEditor";

/**
 * The editor extensions in use.
 *
 * @returns tabs, overlays and resolvers.
 */
export function editorExtensions(): EditorExtensions {
  return {};
}
