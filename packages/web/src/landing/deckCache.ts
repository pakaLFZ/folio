/**
 * The landing page's cache of the last deck list and folder names, one entry
 * per server, so the list shows at once on load and the first read replaces
 * it (spec/chrome/landing.md, "Cache"). Every storage access is inside
 * try/catch: a blocked, full or malformed store is the same as no cache.
 */
import type { DeckRow } from "./DeckRows";

/** What the cache holds for one server. */
export interface CachedList {
  decks: DeckRow[];
  folders: string[];
}

/** The part of `Storage` the cache uses; injected so tests need no browser. */
export type ListStore = Pick<Storage, "getItem" | "setItem">;

/**
 * The cache key of one server.
 *
 * @param origin - the page's origin, e.g. `http://127.0.0.1:4320`.
 * @param root - the server root from the bootstrap, e.g. `/`.
 * @param device - in the desktop app, the device shown: every device has the same origin there.
 * @returns `folio-landing-decks:<origin><root>`, then `#<device>` when given.
 */
export function cacheKey(origin: string, root: string, device?: string): string {
  return `folio-landing-decks:${origin}${root}${device ? `#${device}` : ""}`;
}

/**
 * The browser's `localStorage`, or null where reaching it throws.
 *
 * @returns the store, or null.
 */
export function browserStore(): ListStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Whether a value read back is a deck row in the shape `GET /api/decks` gives. */
function isRow(value: unknown): value is DeckRow {
  const r = value as Partial<DeckRow> | null;
  return !!r && typeof r.token === "string" && typeof r.title === "string" && typeof r.editedAt === "string" && typeof r.archived === "boolean" && (r.folder === null || typeof r.folder === "string");
}

/** A row with only the fields the page uses: `GET /api/decks` sends more, and a list kept by an older version lacks the two newer dates. */
const slim = ({ token, title, editedAt, createdAt, openedAt, archived, folder, unavailable }: DeckRow): DeckRow => ({ token, title, editedAt, createdAt: createdAt ?? "", openedAt: openedAt ?? null, archived, folder, ...(unavailable ? { unavailable } : {}) });

/**
 * Read one server's cached list.
 *
 * @param store - the store, or null when there is none.
 * @param key - from `cacheKey`.
 * @returns the cached list, or null when missing, unreadable or malformed.
 */
export function readCache(store: ListStore | null, key: string): CachedList | null {
  try {
    const raw = store?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedList>;
    const decks = Array.isArray(parsed.decks) && parsed.decks.every(isRow) ? parsed.decks : null;
    const folders = Array.isArray(parsed.folders) && parsed.folders.every((f) => typeof f === "string") ? parsed.folders : null;
    return decks && folders ? { decks: decks.map(slim), folders } : null;
  } catch {
    return null;
  }
}

/**
 * Keep one server's list; a failed write is ignored.
 *
 * @param store - the store, or null when there is none.
 * @param key - from `cacheKey`.
 * @param list - the decks and folder names to keep.
 */
export function writeCache(store: ListStore | null, key: string, list: CachedList): void {
  try {
    store?.setItem(key, JSON.stringify({ decks: list.decks.map(slim), folders: list.folders }));
  } catch {
    return;
  }
}
