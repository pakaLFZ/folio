/**
 * The chat panel beside the board: the comment chosen on the board as a live
 * tiny chat, with its follow bell, where it sits, and the way to its slide.
 * On a phone it covers the board.
 */
import { ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { FolioComment, InboxRow } from "@folio/core";
import { call } from "../api";
import { Chat, FollowBell } from "../comments/Chat";
import { subscribe } from "../stream/client";
import { Button } from "../ui/button";
import { rowLink } from "./inboxData";

/**
 * Keep one comment current.
 *
 * @returns the comment, or null while loading.
 */
function useLiveComment(deck: string, id: string): FolioComment | null {
  const [comment, setComment] = useState<FolioComment | null>(null);
  useEffect(() => {
    setComment(null);
    void call<FolioComment>(`${deck}/comments/${id}`).then(setComment, () => {});
    return subscribe([deck], (m) => {
      const c = m.type === "comment" ? (m.data as { comment: FolioComment }).comment : null;
      if (c?.id === id) setComment(c);
    });
  }, [deck, id]);
  return comment;
}

/**
 * The panel.
 *
 * @param props.row - the card that was opened.
 * @param props.filter - the board filter, carried into the slide link.
 * @param props.onClose - closes the panel.
 */
export function ChatPanel({ row, filter, onClose }: { row: InboxRow; filter: URLSearchParams; onClose: () => void }) {
  const comment = useLiveComment(row.deck, row.id);
  return (
    <aside aria-label="Comment chat" className="glass fixed inset-0 z-[25] flex flex-col sm:inset-auto sm:bottom-3 sm:right-3 sm:top-3 sm:w-[380px] sm:rounded-[24px]">
      <header className="flex items-center gap-1 px-3 pb-1 pt-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">{row.deckTitle} <span className="num text-[11px] font-normal text-ink-faint">{row.slide}</span></p>
          <p className="num truncate text-[11px] text-ink-faint">{row.slots.join(", ") || "whole slide"} / followed by {(comment?.followers ?? row.followers).join(", ")}</p>
        </div>
        {comment ? <FollowBell comment={comment} /> : null}
        <Button asChild size="iconSm" aria-label="Open on its slide" title="Open on its slide"><a href={rowLink(row, filter)}><ExternalLink /></a></Button>
        <Button size="iconSm" aria-label="Close" onClick={onClose}><X /></Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">{comment ? <Chat comment={comment} /> : <p className="text-[12px] text-ink-faint">Opening the chat</p>}</div>
    </aside>
  );
}
