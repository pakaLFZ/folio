/** The outbox as the comments show it: queued comments among the others, queued replies under their thread, a queued resolve as done. */
import { useSyncExternalStore } from "react";
import { marksBounds } from "@folio/core";
import { isQueued, outbox, unheld, type Outgoing, type QueuedComment, type QueuedReply } from "./outbox";
import type { CommentView } from "./useComments";

/** What waits to be sent, live. */
export const useOutgoing = (): Outgoing[] => useSyncExternalStore(outbox.subscribe, outbox.get);

/** A queued comment as a comment, until the server's own takes its place. */
function asComment(q: QueuedComment, whole: { w: number; h: number }): CommentView {
  return {
    id: `queued-${q.key}`, deck: q.deck, slide: q.slide, slideRev: "", region: q.region ?? marksBounds(q.marks) ?? [0, 0, whole.w, whole.h], ...(q.point ? { point: q.point } : {}), marks: q.marks, components: [], shots: null,
    thread: [{ author: "user", at: q.at, text: q.text }], status: "open", assignee: null, createdAt: q.at, updatedAt: q.at, queued: q,
  };
}

/**
 * A deck's comments with what waits to be sent.
 *
 * @param comments - the comments the server gave.
 * @param whole - the canvas, for a comment on the whole slide.
 */
export function withQueued(comments: CommentView[], outgoing: Outgoing[], deck: string, whole: { w: number; h: number }): CommentView[] {
  const mine = outgoing.filter((q) => q.deck === deck);
  if (!mine.length) return comments;
  const status = new Map(mine.flatMap((q) => (q.kind === "status" && !q.refused ? [[q.cid, q.status] as const] : [])));
  const shown = status.size ? comments.map((c) => (status.has(c.id) ? { ...c, status: status.get(c.id)! } : c)) : comments;
  return [...shown, ...mine.flatMap((q) => (q.kind === "create" && !comments.some((c) => isQueued(c, q)) ? [asComment(q, whole)] : []))];
}

/** The replies to a comment its thread does not hold yet. */
export function repliesFor(outgoing: Outgoing[], comment: Pick<CommentView, "id" | "thread">): QueuedReply[] {
  return unheld(outgoing.filter((q): q is QueuedReply => q.kind === "reply" && q.cid === comment.id), comment.thread);
}
