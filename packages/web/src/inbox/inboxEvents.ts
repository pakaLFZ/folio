/**
 * The inbox's live-reload decision, kept pure: which stream messages mean the
 * board must re-fetch. Split from `inboxData.ts` so it can be unit tested
 * without the page bootstrap (`window`, `location`, the stream transport).
 */
import type { StreamMessage } from "@folio/core";

/**
 * Whether a live-stream message means the inbox must re-fetch.
 *
 * A comment, draft or resync can change the board; other events (slide edits,
 * presence, …) cannot. In single deck mode only the scoped deck's events
 * matter, so a message from another deck is ignored.
 *
 * @param message - a stream message.
 * @param scope - the deck the board shows, or null for every deck.
 * @returns true when the message should schedule a reload.
 */
export function inboxEventAffects(message: Pick<StreamMessage, "type" | "deck">, scope: string | null): boolean {
  if (message.type !== "comment" && message.type !== "draft" && message.type !== "resync") return false;
  return scope === null || message.deck === scope;
}
