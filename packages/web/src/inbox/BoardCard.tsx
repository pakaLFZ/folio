/**
 * One card on the inbox board: the region's thumbnail, where it is, the last
 * message and who wrote it. Dragging moves it; the small buttons do the same
 * moves from the keyboard.
 */
import { ArrowDown, ArrowUp, Check, Pause, Play } from "lucide-react";
import type { InboxRow } from "@folio/core";
import { at } from "../boot";
import { cn } from "../ui/cn";
import { ago, rowLink } from "./inboxData";

export type Move = { kind: "column"; column: "queue" | "held" | "done" } | { kind: "step"; delta: -1 | 1 };

/** A small square action on a card. */
function Act({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={(e) => (e.preventDefault(), e.stopPropagation(), onClick())} className="flex size-6 items-center justify-center rounded-full text-ink-muted hover:bg-whisper hover:text-ink [&_svg]:size-3.5">
      {children}
    </button>
  );
}

/**
 * The card.
 *
 * @param props.row - the inbox row.
 * @param props.filter - the board filter, carried into the editor link.
 * @param props.onMove - a move from the card's buttons.
 * @param props.onDragStart - starts a drag of this card.
 * @param props.onOpen - opens the card's chat beside the board (a modified
 *   click opens its slide instead).
 */
export function BoardCard({ row, filter, onMove, onDragStart, onOpen, dragging }: { row: InboxRow; filter: URLSearchParams; onMove: (m: Move) => void; onDragStart: () => void; onOpen: () => void; dragging: boolean }) {
  const thumb = at(`${row.deck}/comments/${row.id}/shot-region.png`);
  return (
    <li
      draggable
      onDragStart={(e) => (e.dataTransfer.setData("text/folio-card", row.id), (e.dataTransfer.effectAllowed = "move"), onDragStart())}
      className={cn("group relative rounded-md bg-surface outline outline-1 outline-line transition-opacity duration-[120ms]", dragging && "opacity-40")}
      data-card={row.id}
    >
      <a href={rowLink(row, filter)} draggable={false} onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey) && (e.preventDefault(), onOpen())} className="block rounded-md p-2 focus-visible:outline-2">
        <span className="mb-1.5 block h-14 overflow-hidden rounded-sm bg-white outline outline-1 outline-line-soft">
          <img src={thumb} alt="" draggable={false} className="size-full object-cover object-left-top" onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")} />
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-ink-faint">
          {row.unread && row.following ? <span className="size-1.5 shrink-0 rounded-full bg-ink" aria-label={`${row.unread} unread`} /> : null}
          <span className="truncate text-ink-muted">{row.deckTitle}</span>
          <span className="num shrink-0">{row.slide}</span>
          <span className="num ml-auto shrink-0">{ago(row.updatedAt)}</span>
        </span>
        {row.slots.length ? <span className="num block truncate text-[10px] text-ink-faint">{row.slots.join(", ")}</span> : null}
        <span className="mt-1 line-clamp-3 text-[12px] leading-snug">
          <span className="num text-[10px] text-ink-muted">{row.lastAuthor} </span>
          {row.lastMessage || "(attachment)"}
        </span>
        {row.assignee || row.orphaned ? (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {row.assignee ? <span className="num rounded-full border border-line px-2 text-[10px] leading-4 text-ink-muted">{row.assignee}</span> : null}
            {row.orphaned ? <span className="rounded-full border border-danger/40 px-2 text-[10px] leading-4 text-danger">{row.orphaned}</span> : null}
          </span>
        ) : null}
      </a>
      <CardActions row={row} onMove={onMove} />
    </li>
  );
}

/** The card's move buttons: up and down the queue, hold or release, resolve. */
function CardActions({ row, onMove }: { row: InboxRow; onMove: (m: Move) => void }) {
  const queue = row.view === "queue";
  return (
    <div className="glass absolute right-3 top-3 flex items-center gap-0.5 rounded-full p-0.5 opacity-0 transition-opacity duration-[120ms] group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
      {queue ? <Act label="Move up the queue" onClick={() => onMove({ kind: "step", delta: -1 })}><ArrowUp /></Act> : null}
      {queue ? <Act label="Move down the queue" onClick={() => onMove({ kind: "step", delta: 1 })}><ArrowDown /></Act> : null}
      {row.view === "held" || row.view === "done" ? <Act label="Back to the queue" onClick={() => onMove({ kind: "column", column: "queue" })}><Play /></Act> : <Act label="Hold" onClick={() => onMove({ kind: "column", column: "held" })}><Pause /></Act>}
      {row.view !== "done" ? <Act label="Resolve" onClick={() => onMove({ kind: "column", column: "done" })}><Check /></Act> : null}
    </div>
  );
}
