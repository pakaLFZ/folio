/**
 * The decks of an ssh device kept on this computer: a folio workspace with one
 * folder per deck, named by its token, and beside it `.saved/<token>.json`,
 * the marks that say which revision of each slide the copy came from. A slide
 * whose file no longer has its marked revision was edited here
 * (spec/live/offline.md).
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isToken } from "@folio/core";
import { DeckStore } from "../deckstore.js";
import { atomicWrite, formatJson, readJson } from "../fsutil.js";

/** Where a slide of a copy came from: its revision here and on the host; a null host revision matches none, so an edit becomes a copy. */
export interface SlideMark {
  local: string;
  remote: string | null;
}

export interface CopyMarks {
  v: 1;
  /** When the marks were last written, ISO 8601. */
  at: string;
  order: string[];
  slides: Record<string, SlideMark>;
}

/** What was changed in a copy since its marks. */
export interface CopyEdits {
  edited: string[];
  added: string[];
  removed: string[];
  moved: boolean;
}

export const copyDir = (root: string, token: string): string => join(root, "decks", token);
const marksFile = (root: string, token: string): string => join(root, ".saved", `${token}.json`);

/** Whether the workspace holds a copy of the deck. */
export function hasCopy(root: string, token: string): boolean {
  return isToken(token) && existsSync(join(copyDir(root, token), "deck.json"));
}

/** The tokens of every deck copied into the workspace. */
export function copyTokens(root: string): string[] {
  const decks = join(root, "decks");
  return existsSync(decks) ? readdirSync(decks).filter((name) => hasCopy(root, name)) : [];
}

/**
 * Marks for a copy as it is on disk now, taken as identical to the host's deck:
 * an export and its import keep every slide byte for byte.
 */
export function marksOf(store: DeckStore): CopyMarks {
  const order = store.slideIds();
  const slides = Object.fromEntries(order.flatMap((id) => {
    const rev = store.readSlide(id)?.rev;
    return rev ? [[id, { local: rev, remote: rev }]] : [];
  }));
  return { v: 1, at: new Date().toISOString(), order, slides };
}

export function writeMarks(root: string, token: string, marks: CopyMarks): void {
  atomicWrite(marksFile(root, token), formatJson({ ...marks, at: new Date().toISOString() }));
}

/**
 * A copy's marks. A copy saved before marks existed (2026-12-23) has none; one
 * with no write log was never edited, so it is marked as it stands, and one
 * with a log gets marks that match nothing, so no edit in it can be lost.
 */
export function readMarks(root: string, token: string): CopyMarks {
  const kept = readJson<CopyMarks | null>(marksFile(root, token), null);
  if (kept?.v === 1) return kept;
  const store = new DeckStore(copyDir(root, token));
  const marks = marksOf(store);
  if (existsSync(join(store.stateDir, "log"))) for (const mark of Object.values(marks.slides)) Object.assign(mark, { local: "", remote: null });
  writeMarks(root, token, marks);
  return marks;
}

/** What was changed in the copy since its marks. */
export function editsOf(store: DeckStore, marks: CopyMarks): CopyEdits {
  const ids = store.slideIds().filter((id) => existsSync(join(store.slidesDir, `${id}.json`)));
  const here = new Set(ids);
  const common = (list: string[]) => list.filter((id) => here.has(id) && marks.slides[id]);
  return {
    edited: ids.filter((id) => marks.slides[id] && store.readSlide(id)?.rev !== marks.slides[id].local),
    added: ids.filter((id) => !marks.slides[id]),
    removed: Object.keys(marks.slides).filter((id) => !here.has(id)),
    moved: common(ids).join() !== common(marks.order).join(),
  };
}

/** How many changes an edit set holds; 0 means the copy is as the host gave it. */
export function countEdits(edits: CopyEdits): number {
  return edits.edited.length + edits.added.length + edits.removed.length + (edits.moved ? 1 : 0);
}

/** How many unsent changes the deck's copy holds. */
export function unsentEdits(root: string, token: string): number {
  return hasCopy(root, token) ? countEdits(editsOf(new DeckStore(copyDir(root, token)), readMarks(root, token))) : 0;
}
