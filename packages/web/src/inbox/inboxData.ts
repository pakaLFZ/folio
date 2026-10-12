/**
 * Inbox data in the browser: rows across every deck, kept live, with the
 * filter held in the URL so Back restores the list as it was.
 */
import { useEffect, useState } from "react";
import type { InboxRow, InboxView } from "@folio/core";
import { call } from "../api";
import { at } from "../boot";
import { subscribe } from "../stream/client";

export interface InboxData {
  rows: InboxRow[];
  counts: Record<InboxView, number>;
  unread: number;
}

export const FILTER_KEYS = ["view", "deck", "role", "author", "search", "newerThanDays", "done"] as const;

/**
 * The inbox filter in a URL's query.
 *
 * @returns the filter as query parameters; the default view is the whole board.
 */
export function filterFromUrl(search = location.search): URLSearchParams {
  const params = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    const v = params.get(k === "view" ? "view" : k) ?? params.get(`inbox.${k}`);
    if (v) out.set(k, v);
  }
  if (!out.get("view")) out.set("view", "board");
  return out;
}

/**
 * Follow the inbox for a filter.
 *
 * @param filter - the query to send.
 * @returns the rows, the counts per view and the unread total, or null while loading.
 */
export function useInbox(filter: string): InboxData | null {
  const [data, setData] = useState<InboxData | null>(null);
  useEffect(() => {
    const load = () => void call<InboxData>(`api/inbox?${filter}`).then(setData, () => {});
    load();
    const off = subscribe(["*"], (m) => (m.type === "comment" || m.type === "draft" || m.type === "resync" ? load() : undefined));
    const timer = setInterval(load, 30_000);
    return () => (off(), clearInterval(timer));
  }, [filter]);
  return data;
}

/**
 * The address that opens a row where it was made, carrying the inbox filter.
 *
 * @param row - an inbox row.
 * @param filter - the current filter, so the editor can walk the same list.
 * @returns the editor URL for a comment, or for a draft.
 */
export function rowLink(row: InboxRow, filter: URLSearchParams): string {
  const q = new URLSearchParams({ slide: row.slide });
  if (row.view === "drafts") q.set("draft", row.id);
  else q.set("comment", row.id);
  for (const [k, v] of filter) q.set(`inbox.${k}`, v);
  return at(`${row.deck}/?${q}`);
}

/**
 * How long ago a time was, briefly.
 *
 * @returns e.g. `4 min`, `3 h`, `2 d`.
 */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}
