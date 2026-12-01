/**
 * The board's columns: Drafts, then the task columns Queue, In progress,
 * Your turn, Held and Done. Task cards drag between the task columns; drafts are
 * not tasks yet, so the Drafts column neither gives nor takes a card. On a
 * wide screen an empty column collapses to a slim rail, which opens again
 * while a dragged card is over it.
 */
import { useState, type ReactNode, type Ref } from "react";
import type { InboxRow, InboxView } from "@folio/core";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { BoardCard, type Move } from "./BoardCard";
import { drawOrder, GroupedCards } from "./BoardGroups";
import { useDropColumn, type BoardColumn } from "./boardDnd";
import { ColumnCards, DragCard } from "./boardDndParts";
import { ClearColumn } from "./ClearColumn";

export type Column = BoardColumn & { view: InboxView };

export const COLUMNS: Column[] = [
  { view: "drafts", title: "Drafts", drop: null },
  { view: "queue", title: "Queue", drop: "queue" },
  { view: "progress", title: "In progress", drop: null },
  { view: "review", title: "Your turn", drop: null },
  { view: "held", title: "Held", drop: "held" },
  { view: "done", title: "Done", drop: "done" },
];
const DONE_SHOWN = 30;
const EMPTY: Partial<Record<InboxView, string>> = { drafts: "No drafts", queue: "No task waits for an agent.", review: "Nothing needs you." };

type CardProps = { filter: URLSearchParams; deckShown: boolean; grouped: boolean; onMove: (row: InboxRow, m: Move) => void; onOpen: (row: InboxRow) => void };

const SECTION = "flex w-[280px] shrink-0 snap-start flex-col rounded-pane bg-column";
const OPEN = "sm:w-auto sm:min-w-[280px] sm:flex-1";
const RAIL = "sm:w-11 sm:flex-none";

/**
 * A column's frame: its title, count and "Clear all" over its list of cards.
 *
 * @param props.collapsed - an empty column on a wide screen: a 44 px rail whose
 *   title and count read top to bottom; a phone ignores it.
 */
function ColumnShell({ col, rows, listRef, drop, collapsed = false, children }: { col: Column; rows: InboxRow[]; listRef?: Ref<HTMLUListElement>; drop?: { accepts: boolean; over: boolean }; collapsed?: boolean; children: ReactNode }) {
  return (
    <section aria-label={col.title} data-collapsed={collapsed || undefined} className={cn(SECTION, collapsed ? RAIL : OPEN)}>
      <header className={cn("flex items-center px-[var(--panel-pad)] pb-0.5 pt-2.5", collapsed && "sm:justify-center sm:px-0 sm:pb-2 sm:pt-3")}>
        <h2 className={cn("flex items-baseline gap-2 text-[12px] font-medium", collapsed && "sm:items-center sm:[writing-mode:vertical-rl]")}>{col.title}<span className="num text-[11px] font-normal text-ink-faint">{rows.length}</span></h2>
        {rows.length ? <ClearColumn view={col.view} title={col.title} rows={rows} /> : null}
      </header>
      <ul
        ref={listRef}
        data-drop={drop?.accepts ? (drop.over ? "over" : "open") : undefined}
        className={cn("scroll-stable flex min-h-24 flex-1 flex-col gap-1.5 rounded-pane pl-[var(--panel-pad)] pr-[calc(var(--panel-pad)-var(--scrollbar-w))] pb-2 pt-1 transition-colors duration-[120ms]", collapsed && "sm:p-0", drop?.accepts && "outline outline-1 -outline-offset-1 outline-line-strong", drop?.over && "bg-whisper outline-ink/40")}
      >
        {children}
      </ul>
    </section>
  );
}

const emptyLine = (text: string, collapsed = false) => <li className={cn("px-1 py-3 text-[11px] text-ink-faint", collapsed && "sm:hidden")}>{text}</li>;

/** The user's drafts, newest first: plain cards that open on their slide. */
function DraftsColumn({ col, rows, filter, deckShown, grouped, onMove }: { col: Column; rows: InboxRow[] } & CardProps) {
  const newest = [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <ColumnShell col={col} rows={rows} collapsed={!rows.length}>
      <GroupedCards rows={newest} grouped={grouped} deckShown={deckShown} card={(r) => <BoardCard key={r.id} row={r} filter={filter} deckShown={deckShown} onMove={(m) => onMove(r, m)} onOpen={() => {}} />} />
      {newest.length ? null : emptyLine(EMPTY.drafts!, true)}
    </ColumnShell>
  );
}

/**
 * A task column with its drop zone. It collapses while it has no cards, none
 * placed by a drag and no drag over it; the Queue never groups by page.
 */
function TaskColumn({ col, rows, filter, deckShown, grouped, onMove, onOpen }: { col: Column; rows: InboxRow[] } & CardProps) {
  const [more, setMore] = useState(false);
  const { rows: placed, accepts, over, setNodeRef } = useDropColumn(col.view, col.drop);
  const byPage = grouped && col.view !== "queue";
  const shown = drawOrder(col.view === "done" && !more ? placed.slice(0, DONE_SHOWN) : placed, byPage);
  const collapsed = !rows.length && !placed.length && !over;
  return (
    <ColumnShell col={col} rows={rows} listRef={setNodeRef} drop={{ accepts, over }} collapsed={collapsed}>
      <ColumnCards view={col.view} ids={shown.map((r) => r.id)}>
        <GroupedCards rows={shown} grouped={byPage} deckShown={deckShown} card={(r) => (
          <DragCard key={r.id} row={r} sourceOnly={!col.drop}>
            {(dnd) => <BoardCard row={r} filter={filter} deckShown={deckShown} dnd={dnd} onMove={(m) => onMove(r, m)} onOpen={() => onOpen(r)} />}
          </DragCard>
        )} />
      </ColumnCards>
      {placed.length ? null : emptyLine(accepts ? "Drop here" : EMPTY[col.view] ?? "Empty", collapsed)}
      {rows.length > shown.length ? <li><Button size="sm" onClick={() => setMore(true)}>Show {rows.length - shown.length} more</Button></li> : null}
    </ColumnShell>
  );
}

/** One column of the board: drafts or tasks. */
export function BoardColumnView(props: { col: Column; rows: InboxRow[] } & CardProps) {
  return props.col.view === "drafts" ? <DraftsColumn {...props} /> : <TaskColumn {...props} />;
}