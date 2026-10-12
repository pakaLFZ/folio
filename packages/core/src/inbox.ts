/**
 * The comment inbox, pure part: one index row per comment across every deck,
 * the views, unread state, and filtering.
 */
import { commentTurn, type FolioComment } from "./comments.js";

export type InboxView = "needs-me" | "waiting" | "answered" | "resolved" | "drafts";

export interface InboxRow {
  id: string;
  deck: string;
  deckTitle: string;
  slide: string;
  slots: string[];
  roles: string[];
  status: FolioComment["status"] | "draft";
  view: InboxView;
  turn: "agent" | "user";
  lastMessage: string;
  lastAuthor: string;
  authors: string[];
  assignee: string | null;
  updatedAt: string;
  createdAt: string;
  unread: number;
  orphaned: string | null;
  text: string;
}

/** Messages the user has seen, per comment id. */
export type ReadState = Record<string, number>;

/**
 * Which inbox view a comment belongs to.
 *
 * @returns `resolved` once resolved, `answered` when a worker marked it done,
 *   `needs-me` when a worker replied last, `waiting` when the user did.
 */
export function viewOf(comment: FolioComment, user = "user"): InboxView {
  if (comment.status === "resolved") return "resolved";
  if (comment.status === "answered") return "answered";
  return commentTurn(comment.thread, user) === "user" ? "needs-me" : "waiting";
}

/**
 * Build the inbox index.
 *
 * @param comments - every comment with its deck title and orphan reason.
 * @param read - the user's read state.
 * @param user - the user's name.
 * @returns one row per comment, newest activity first.
 */
export function inboxIndex(comments: { comment: FolioComment; deckTitle: string; orphaned: string | null }[], read: ReadState, user = "user"): InboxRow[] {
  return comments
    .map(({ comment: c, deckTitle, orphaned }) => {
      const last = c.thread[c.thread.length - 1];
      const unread = c.thread.slice(read[c.id] ?? 0).filter((m) => m.author !== user).length;
      return {
        id: c.id, deck: c.deck, deckTitle, slide: c.slide,
        slots: c.components.map((k) => k.slot), roles: [...new Set(c.components.map((k) => k.role))],
        status: c.status, view: viewOf(c, user), turn: commentTurn(c.thread, user),
        lastMessage: last?.text ?? "", lastAuthor: last?.author ?? user,
        authors: [...new Set(c.thread.map((m) => m.author))], assignee: c.assignee,
        updatedAt: c.updatedAt, createdAt: c.createdAt, unread, orphaned,
        text: c.thread.map((m) => m.text).join("\n").toLowerCase(),
      };
    })
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export interface InboxQuery {
  view?: InboxView | "all" | "open";
  deck?: string;
  slide?: string;
  role?: string;
  author?: string;
  olderThanDays?: number;
  newerThanDays?: number;
  search?: string;
}

/**
 * Filter the index.
 *
 * @param rows - from `inboxIndex`.
 * @param q - the filters; `open` means every view but resolved.
 * @param now - the time, for the age filters.
 * @returns the matching rows, order kept.
 */
export function filterInbox(rows: InboxRow[], q: InboxQuery, now = Date.now()): InboxRow[] {
  const day = 86_400_000;
  const needle = q.search?.trim().toLowerCase();
  return rows.filter((r) => {
    if (q.view === "open" ? r.view === "resolved" : q.view && q.view !== "all" && r.view !== q.view) return false;
    if ((q.deck && r.deck !== q.deck && r.deckTitle !== q.deck) || (q.slide && r.slide !== q.slide)) return false;
    if ((q.role && !r.roles.includes(q.role)) || (q.author && !r.authors.includes(q.author))) return false;
    const age = (now - Date.parse(r.updatedAt)) / day;
    if ((q.olderThanDays !== undefined && age < q.olderThanDays) || (q.newerThanDays !== undefined && age > q.newerThanDays)) return false;
    return !needle || r.text.includes(needle) || r.slots.some((s) => s.includes(needle));
  });
}

/**
 * Count rows per view.
 *
 * @returns the number of rows in each view.
 */
export function inboxCounts(rows: InboxRow[]): Record<InboxView, number> {
  const out: Record<InboxView, number> = { "needs-me": 0, waiting: 0, answered: 0, resolved: 0, drafts: 0 };
  for (const r of rows) out[r.view] += 1;
  return out;
}
