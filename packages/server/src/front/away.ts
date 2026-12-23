/** What the front answers itself while a host is away: the deck list with the decks that have no copy, the writes a copy can take, and a slide saved into its copy when the link drops under it. */
import { DeckStore } from "../deckstore.js";
import { copyDir, hasCopy, readMarks } from "../offline/copies.js";
import type { PatchOp } from "@folio/core";
import { lastListed, type ListedDeck } from "./keeper.js";

/** The writes that stay in a deck's slides, and so can be sent back; every other one needs the host. */
const TAKEN = [
  /^PATCH [^/]+\/slides\/[^/]+$/,
  /^POST [^/]+\/slides(\/(paste|archive)|\/[^/]+\/(duplicate|archive|overrides))?$/,
  /^POST [^/]+\/(order|figures|undo|redo|measure|export-(pdf-notes|pdf|pptx|folio))$/,
  /^POST api\/viewing$/,
];

/**
 * Whether a copy may take a request.
 *
 * @param method - the request's method.
 * @param path - its path without a leading slash or query.
 */
export function takenOffline(method: string, path: string): boolean {
  return method === "GET" || method === "HEAD" || TAKEN.some((rule) => rule.test(`${method} ${path}`));
}

/**
 * The host's deck list while it is away: a deck with a copy as the copy is
 * now, in the folder it has on the host, and the others marked `unavailable`.
 *
 * @param root - the copies' workspace.
 * @param copies - the copies' rows, from their own server.
 */
export function awayDecks(root: string, copies: ListedDeck[]): ListedDeck[] {
  const listed = new Map(lastListed(root).decks.map((d) => [d.token, d]));
  const here = new Set(copies.map((d) => d.token));
  const kept = copies.map((d) => ({ ...d, folder: listed.get(d.token)?.folder ?? null }));
  return [...kept, ...[...listed.values()].filter((d) => !here.has(d.token)).map((d) => ({ ...d, unavailable: true }))];
}

/**
 * Save a slide edit into the deck's copy when the host cannot be reached.
 *
 * @param from - the revision the page made the edit on.
 * @returns the saved slide, or null when the copy has no such revision to edit.
 */
export async function saveToCopy(root: string, token: string, id: string, ops: PatchOp[], from: string | null): Promise<{ id: string; rev: string; spec: unknown } | null> {
  if (!hasCopy(root, token)) return null;
  const store = new DeckStore(copyDir(root, token));
  const now = store.readSlide(id)?.rev;
  const mark = readMarks(root, token).slides[id];
  if (!now || !from || !(now === from || (mark?.remote === from && mark.local === now))) return null;
  const saved = await store.patchSlide(id, ops, now, "user");
  return saved.ok ? { id, rev: saved.rev, spec: saved.spec } : null;
}
