/**
 * The inbox at `/inbox`, as a task board: Queue, In progress, Review, Held and
 * Done. Comments are the agents' tasks. Dragging orders the queue (agents take
 * the top card) and moves cards between columns; the user's drafts open from
 * a toggle above the board.
 */
import { useMemo, useState } from "react";
import { rankBetween, type InboxRow, type InboxView } from "@folio/core";
import { call } from "../api";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Select } from "../ui/select";
import { ThemeSwitch } from "../ui/ThemeSwitch";
import { BoardCard, type Move } from "./BoardCard";
import { BoardSettings, HiddenDoneMatches, storeDoneShown, storedDoneShown } from "./BoardSettings";
import { BoardDnd, useDropColumn } from "./boardDnd";
import { ColumnCards, DragCard } from "./boardDndParts";
import { ChatPanel } from "./ChatPanel";
import { originParams, ReturnButton } from "./ReturnButton";
import { useFollowNotifications } from "./notify";
import { ago, deckScope, filterFromUrl, rowLink, singleDeckMode, useInbox } from "./inboxData";

const COLUMNS: { view: Exclude<InboxView, "drafts">; title: string; drop: "queue" | "held" | "done" | null }[] = [
  { view: "queue", title: "Queue", drop: "queue" },
  { view: "progress", title: "In progress", drop: null },
  { view: "review", title: "Review", drop: null },
  { view: "held", title: "Held", drop: "held" },
  { view: "done", title: "Done", drop: "done" },
];
const DONE_SHOWN = 30;

/**
 * Send a move to the server.
 *
 * @param row - the card.
 * @param column - its new column.
 * @param rank - its new queue rank, if it changes.
 */
function moveCard(row: InboxRow, column: "queue" | "held" | "done", rank?: number): Promise<unknown> {
  return call("api/inbox/move", { method: "POST", json: { deck: row.deck, id: row.id, column, ...(rank !== undefined ? { rank } : {}) } });
}

/** One column with its drop zone. */
function Column({ col, rows, filter, deckShown, onMove, onOpen }: {
  col: (typeof COLUMNS)[number]; rows: InboxRow[]; filter: URLSearchParams; deckShown: boolean; onMove: (row: InboxRow, m: Move) => void; onOpen: (row: InboxRow) => void;
}) {
  const [more, setMore] = useState(false);
  const { rows: placed, accepts, over, setNodeRef } = useDropColumn(col.view, col.drop);
  const shown = col.view === "done" && !more ? placed.slice(0, DONE_SHOWN) : placed;
  return (
    <section aria-label={col.title} className="flex w-[272px] shrink-0 snap-start flex-col rounded-pane bg-column sm:w-auto sm:min-w-0 sm:flex-1">
      <header className="px-3 pb-0.5 pt-2.5">
        <h2 className="flex items-baseline gap-2 text-[12px] font-medium">{col.title}<span className="num text-[11px] font-normal text-ink-faint">{rows.length}</span></h2>
      </header>
      <ul
        ref={setNodeRef}
        data-drop={accepts ? (over ? "over" : "open") : undefined}
        className={cn("scroll-stable flex min-h-24 flex-1 flex-col gap-1.5 rounded-pane px-2 pb-2 pt-1 transition-colors duration-[120ms]", accepts && "outline outline-1 -outline-offset-1 outline-line-strong", over && "bg-whisper outline-ink/40")}
      >
        <ColumnCards view={col.view} ids={shown.map((r) => r.id)}>
          {shown.map((r) => (
            <DragCard key={r.id} row={r} sourceOnly={!col.drop}>
              {(dnd) => <BoardCard row={r} filter={filter} deckShown={deckShown} dnd={dnd} onMove={(m) => onMove(r, m)} onOpen={() => onOpen(r)} />}
            </DragCard>
          ))}
        </ColumnCards>
        {!placed.length ? <li className="px-1 py-3 text-[11px] text-ink-faint">{accepts ? "Drop here" : col.view === "queue" ? "No task waits for an agent." : col.view === "review" ? "Nothing needs you." : "Empty"}</li> : null}
        {rows.length > shown.length ? <li><Button size="sm" onClick={() => setMore(true)}>Show {rows.length - shown.length} more</Button></li> : null}
      </ul>
    </section>
  );
}

/** The user's drafts, opened from the toggle. */
function Drafts({ rows, deckShown }: { rows: InboxRow[]; deckShown: boolean }) {
  if (!rows.length) return <p className="px-1 pb-3 text-[12px] text-ink-faint">No drafts. A comment you start and leave is kept here.</p>;
  return (
    <ul className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
      {rows.map((r) => (
        <li key={r.id} className="w-60 shrink-0 rounded-card bg-surface outline outline-1 outline-line">
          <a href={rowLink(r)} className="block p-2 text-[12px]">
            <span className="flex gap-1.5 text-[11px] text-ink-faint">{deckShown ? <span className="truncate text-ink-muted">{r.deckTitle}</span> : null}<span className={cn("num", !deckShown && "text-ink-muted")}>{r.slide}</span><span className="num ml-auto">{ago(r.updatedAt)}</span></span>
            <span className="line-clamp-2">{r.lastMessage || "(sketch only)"}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The header: the way back to the deck, title, unread count, search, the deck filter and Drafts. */
function BoardHeader({ data, filter, update, chatOpen, showDrafts, onDrafts, settings }: { data: ReturnType<typeof useInbox>; filter: URLSearchParams; update: (k: string, v: string) => void; chatOpen: boolean; showDrafts: boolean; onDrafts: () => void; settings: React.ReactNode }) {
  const cards = (data?.rows ?? []).filter((r) => r.view !== "drafts");
  const decks = new Map<string, { value: string; label: string; count: number }>();
  for (const r of cards) {
    const d = decks.get(r.deck) ?? { value: r.deck, label: r.deckTitle, count: 0 };
    decks.set(r.deck, { ...d, count: d.count + 1 });
  }
  return (
    <header className={cn("flex flex-wrap items-center gap-2 px-3 pb-2 pt-3 sm:px-4", chatOpen && "sm:pr-[400px]")}>
      <ReturnButton />
      <h1 className="text-[13px] font-medium">Inbox</h1>
      <span className="num text-[11px] text-ink-faint">{data ? `${data.unread} unread` : singleDeckMode ? "reading the deck" : "reading every deck"}</span>
      <span className="flex-1" />
      <input value={filter.get("search") ?? ""} onChange={(e) => update("search", e.target.value)} placeholder="Search" aria-label="Search messages and slots" className="h-8 w-40 rounded-control border border-line bg-raised px-3 text-[12px] sm:w-56" />
      {singleDeckMode ? null : <Select label="Deck" all="Every deck" value={filter.get("deck") ?? ""} options={[...decks.values()]} allCount={cards.length} onChange={(v) => update("deck", v)} />}
      <Button size="sm" variant={showDrafts ? "solid" : "outline"} onClick={onDrafts} className="h-8 text-[12px]">Drafts <span className="num text-[11px] opacity-70">{data?.counts.drafts ?? ""}</span></Button>
      {settings}
      <ThemeSwitch />
    </header>
  );
}

/**
 * Card moves: a drop at a place in a column, and the card buttons.
 *
 * @param byView - the cards per column, in board order.
 * @returns the drop and move handlers.
 */
function boardMoves(byView: Record<string, InboxRow[]>) {
  const queue = byView.queue ?? [];
  const onDrop = (row: InboxRow, col: (typeof COLUMNS)[number], index: number) => {
    if (!col.drop) return Promise.resolve();
    const others = queue.filter((r) => r.id !== row.id);
    return moveCard(row, col.drop, col.view === "queue" ? rankBetween(others[index - 1]?.rank, others[index]?.rank) : undefined);
  };
  const onMove = (row: InboxRow, m: Move) => {
    if (m.kind === "column") return void moveCard(row, m.column, m.column === "queue" ? rankBetween(queue.at(-1)?.rank, undefined) : undefined);
    const i = queue.findIndex((r) => r.id === row.id);
    const j = i + m.delta;
    if (j < 0 || j >= queue.length) return;
    const [lo, hi] = m.delta < 0 ? [queue[j - 1]?.rank, queue[j]!.rank] : [queue[j]!.rank, queue[j + 1]?.rank];
    void moveCard(row, "queue", rankBetween(lo, hi));
  };
  return { onDrop, onMove };
}

/**
 * The board filter, kept in the URL so Back restores it.
 *
 * @returns the filter and a setter for one key (an empty value removes it).
 */
function useBoardFilter(): [URLSearchParams, (k: string, v: string) => void] {
  const [filter, setFilter] = useState(() => {
    const f = filterFromUrl();
    if (f.get("view") !== "drafts") f.set("view", "board");
    if (!f.has("done") && !storedDoneShown()) f.set("done", "hidden");
    return f;
  });
  const update = (k: string, v: string) => {
    const next = new URLSearchParams(filter);
    if (v) next.set(k, v);
    else next.delete(k);
    setFilter(next);
    history.replaceState(null, "", `?${new URLSearchParams([...originParams(), ...next])}`);
  };
  return [filter, update];
}

/** The page. */
export function InboxPage() {
  const [filter, update] = useBoardFilter();
  const [scope] = useState(() => deckScope());
  const query = useMemo(() => {
    const q = new URLSearchParams(filter);
    q.set("view", "all");
    q.delete("done");
    q.delete("deck");
    if (scope) q.set("scope", scope);
    return q.toString();
  }, [filter, scope]);
  const data = useInbox(query);
  const deck = singleDeckMode ? null : filter.get("deck");
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => !deck || r.deck === deck || r.deckTitle === deck), [data, deck]);
  const [showDrafts, setShowDrafts] = useState(filter.get("view") === "drafts");
  const [chat, setChat] = useState<InboxRow | null>(null);
  useFollowNotifications();
  const byView = useMemo(() => {
    const out: Record<string, InboxRow[]> = {};
    for (const r of rows) (out[r.view] ??= []).push(r);
    return out;
  }, [rows]);
  const { onDrop, onMove } = boardMoves(byView);
  const doneShown = filter.get("done") !== "hidden";
  const setDoneShown = (shown: boolean) => (storeDoneShown(shown), update("done", shown ? "" : "hidden"));
  return (
    <div className="flex h-full flex-col">
      <BoardHeader data={data} filter={filter} update={update} chatOpen={!!chat} showDrafts={showDrafts} onDrafts={() => setShowDrafts(!showDrafts)} settings={<BoardSettings doneShown={doneShown} onDoneShown={setDoneShown} />} />
      {showDrafts ? <div className="px-3 sm:px-4"><Drafts rows={byView.drafts ?? []} deckShown={!scope} /></div> : null}
      {!doneShown && filter.get("search") ? <HiddenDoneMatches count={byView.done?.length ?? 0} onShow={() => setDoneShown(true)} /> : null}
      <BoardDnd byView={byView} columns={COLUMNS} onDrop={(row, target, index) => onDrop(row, COLUMNS.find((c) => c.drop === target)!, index)} renderLifted={(r) => <BoardCard row={r} filter={filter} deckShown={!scope} onMove={() => {}} onOpen={() => {}} />}>
      <main className="flex min-h-0 flex-1 snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-3 has-[[data-placeholder]]:snap-none sm:snap-none sm:px-4">
        {COLUMNS.filter((col) => doneShown || col.view !== "done").map((col) => <Column key={col.view} col={col} rows={byView[col.view] ?? []} filter={filter} deckShown={!scope} onMove={onMove} onOpen={setChat} />)}
        {chat ? <div className="hidden w-[380px] shrink-0 sm:block" aria-hidden /> : null}
      </main>
      </BoardDnd>
      {chat ? <ChatPanel row={(data?.rows ?? []).find((r) => r.id === chat.id) ?? chat} onClose={() => setChat(null)} /> : null}
    </div>
  );
}
