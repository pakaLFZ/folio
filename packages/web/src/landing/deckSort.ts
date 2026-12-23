/**
 * The deck list's order: what it ranks by and which way, how folders and decks
 * follow it, and how the choice is kept per browser (spec/chrome/landing.md,
 * "Sort"). The four rankings and the "undated last" rule follow paperbank's
 * library.
 */
import type { DeckRow } from "./DeckRows";

export type SortBy = "edited" | "opened" | "created" | "name";

export interface Sort {
  by: SortBy;
  /** Oldest first for a date, Z to A for a name. */
  reverse: boolean;
}

const SORT_KEY = "folio-landing-sort";
const DEFAULT: Sort = { by: "edited", reverse: false };
const BYS: readonly SortBy[] = ["edited", "opened", "created", "name"];

const names = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** The date a deck is ranked by, "" when it has none. */
function dateOf(deck: DeckRow, by: Exclude<SortBy, "name">): string {
  return { edited: deck.editedAt, opened: deck.openedAt, created: deck.createdAt }[by] ?? "";
}

/** Compare two ISO dates, newest first unless reversed; a missing date comes last either way. */
function byDate(a: string, b: string, reverse: boolean): number {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  return reverse ? a.localeCompare(b) : b.localeCompare(a);
}

/**
 * Items ranked by name or by a date; equal dates stay in name order.
 *
 * @param nameOf - an item's name.
 * @param stampOf - an item's date under `by`, "" when it has none.
 */
function rank<T>(items: readonly T[], sort: Sort, nameOf: (item: T) => string, stampOf: (item: T, by: Exclude<SortBy, "name">) => string): T[] {
  const { by, reverse } = sort;
  if (by === "name") return [...items].sort((a, b) => names.compare(nameOf(a), nameOf(b)) * (reverse ? -1 : 1));
  return [...items].sort((a, b) => byDate(stampOf(a, by), stampOf(b, by), reverse) || names.compare(nameOf(a), nameOf(b)));
}

/** The decks in the chosen order. */
export function sortDecks(decks: readonly DeckRow[], sort: Sort): DeckRow[] {
  return rank(decks, sort, (d) => d.title, dateOf);
}

/**
 * The folder names in the chosen order: a folder's date is the newest among
 * its decks, so an empty folder comes last.
 *
 * @param folders - the folder names.
 * @param decks - the decks shown, whose `folder` names the one they are in.
 */
export function sortFolders(folders: readonly string[], decks: readonly DeckRow[], sort: Sort): string[] {
  const newest = (name: string, by: Exclude<SortBy, "name">) => decks.reduce((at, d) => (d.folder === name && dateOf(d, by) > at ? dateOf(d, by) : at), "");
  return rank(folders, sort, (name) => name, newest);
}

/**
 * Read a kept choice.
 *
 * @param raw - what the browser kept: JSON, or the bare word `edited` or `name` of versions before 2026-12-23.
 * @returns the choice; last edited, newest first, when nothing readable is kept.
 */
export function parseSort(raw: string | null): Sort {
  if (raw === "name") return { by: "name", reverse: false };
  try {
    const kept = JSON.parse(raw ?? "null") as Partial<Sort> | null;
    return kept && BYS.includes(kept.by as SortBy) ? { by: kept.by as SortBy, reverse: kept.reverse === true } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** The order this browser last chose. */
export function storedSort(): Sort {
  try {
    return parseSort(localStorage.getItem(SORT_KEY));
  } catch {
    return DEFAULT;
  }
}

/** Keep the order in this browser; a blocked store leaves it for this page only. */
export function storeSort(sort: Sort): void {
  try {
    localStorage.setItem(SORT_KEY, JSON.stringify(sort));
  } catch {
    return;
  }
}
