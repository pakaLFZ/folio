/**
 * "Mark all read" beside the board's unread count: one quiet text button that
 * records every followed comment of the board's scope as read. The server's
 * `read` event then refreshes the count, the dots and the inbox badge.
 */
import { useState } from "react";
import { call } from "../api";

/**
 * The button; the caller shows it only while something is unread.
 *
 * @param props.scope - the deck the board shows, or null for every deck.
 */
export function MarkAllRead({ scope }: { scope: string | null }) {
  const [busy, setBusy] = useState(false);
  const markAll = () => {
    setBusy(true);
    call("api/inbox/read-all", { method: "POST", json: { scope } }).catch(() => {}).finally(() => setBusy(false));
  };
  return (
    <button type="button" disabled={busy} onClick={markAll} className="-my-1 h-6 rounded-chip px-1.5 text-[11px] text-ink-faint transition-colors duration-[120ms] hover:bg-whisper hover:text-ink disabled:opacity-40">
      Mark all read
    </button>
  );
}
