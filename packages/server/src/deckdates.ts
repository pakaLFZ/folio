/**
 * The dates a deck list ranks by besides the last edit: when the deck's folder
 * was made, and when an editor tab last showed the deck. The second is one
 * file in the deck's own state folder, `.folio/opened.json`, which no watcher
 * follows and no export carries (spec/chrome/landing.md, "Sort").
 */
import { statSync } from "node:fs";
import { join } from "node:path";
import { atomicWrite, formatJson, readJson } from "./fsutil.js";

const OPENED_FILE = ".folio/opened.json";

/**
 * When a deck was made: the birth time of its folder, which a rename or a move
 * keeps. A folder copied or cloned is born after its files were written, and
 * some file systems record no birth time; the last edit then stands in.
 *
 * @param dir - the deck folder.
 * @param editedAt - the deck's last edit, ISO 8601.
 * @returns the earlier of the two, as ISO 8601.
 */
export function createdAt(dir: string, editedAt: string): string {
  const born = statSync(dir, { throwIfNoEntry: false })?.birthtimeMs ?? 0;
  return born > 0 ? new Date(Math.min(born, Date.parse(editedAt))).toISOString() : editedAt;
}

/**
 * When the deck was last opened in an editor.
 *
 * @param dir - the deck folder.
 * @returns the time as ISO 8601, or null when never opened or unreadable.
 */
export function openedAt(dir: string): string | null {
  try {
    const { at } = readJson<{ at?: unknown }>(join(dir, OPENED_FILE), {});
    return typeof at === "string" && !Number.isNaN(Date.parse(at)) ? at : null;
  } catch {
    return null;
  }
}

/**
 * Record that an editor tab shows the deck now.
 *
 * @param dir - the deck folder.
 * @param at - the time.
 */
export function markOpened(dir: string, at = new Date()): void {
  atomicWrite(join(dir, OPENED_FILE), formatJson({ at: at.toISOString() }));
}
