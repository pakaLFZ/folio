/**
 * Read state for the whole board: "Mark all read" over a scope, the pages
 * the board names, and the `read` stream event that tells open pages the
 * unread counts changed.
 */
import { follows, onBoard } from "@folio/core";
import type { FolioApp } from "../app.js";
import type { DeckStore } from "../deckstore.js";
import { listComments, markRead } from "./store.js";

/**
 * Each slide's page: its place in the deck order, counted from 1.
 *
 * @param store - the deck.
 * @returns slide id to page number, for the slides the deck shows.
 */
export function slidePages(store: DeckStore): Map<string, number> {
  return new Map(store.slideIds().map((id, i) => [id, i + 1]));
}

/**
 * Tell the open pages of some decks that the read state changed, so the
 * board, the inbox badge and the unread bells re-fetch.
 *
 * @param app - the server state.
 * @param tokens - the decks whose comments were read.
 */
export function publishRead(app: FolioApp, tokens: string[]): void {
  // An event, not a reading: a page whose stream reconnects meanwhile (a chat
  // panel closing changes its subscriptions) gets it replayed, not lost.
  for (const token of tokens) app.hub.publish(token, "read", {});
}

/**
 * Mark every followed comment on the board as read, in one deck or in all.
 *
 * @param app - the server state.
 * @param user - the user whose read state is written.
 * @param scope - a deck token, or null for every deck.
 * @returns how many comments were marked.
 */
export function markAllRead(app: FolioApp, user: string, scope: string | null): { marked: number } {
  const stores = [...app.workspace.decks.values()].filter((s) => !scope || s.token === scope);
  const seen: Record<string, number> = {};
  for (const store of stores) {
    for (const c of listComments(store, true)) if (onBoard(c) && follows(c, user)) seen[c.id] = c.thread.length;
  }
  markRead(app.config.root, user, seen);
  publishRead(app, stores.map((s) => s.token));
  return { marked: Object.keys(seen).length };
}