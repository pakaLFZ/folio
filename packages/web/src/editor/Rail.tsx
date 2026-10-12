/**
 * The deck rail: every slide as a live thumbnail, drawn only once it scrolls
 * into view. Click selects one slide, Ctrl/Cmd+click toggles one, Shift+click
 * selects a range; dragging moves the selection, right-click opens the slide
 * menu. A danger dot marks a slide with an active warning.
 */
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import type { Pack } from "@folio/core";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import { cn } from "../ui/cn";
import { paneStyle } from "./chrome";
import type { DeckState, DeckStore } from "./deckState";
import { DropLine, useRailDrop } from "./RailDrop";
import { RailMenu } from "./RailMenu";
import { clickSlide, collapseSelection, extendSelection, selectedIds } from "./railSelection";
import { slideEnv, type FigureResolver } from "./slideEnv";

/**
 * Whether an element has entered the viewport once.
 *
 * @returns a ref and a flag that turns true the first time it is visible.
 */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || seen) return;
    const io = new IntersectionObserver(([e]) => e!.isIntersecting && setSeen(true), { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return { ref, seen };
}

/** How a thumbnail is marked and what its drag and pointer events do. */
interface ThumbMarks {
  selected: boolean;
  multi: boolean;
  dimmed: boolean;
  onDragStart: (e: DragEvent, id: string) => void;
  onDragEnd: () => void;
}

/** What a click with these modifier keys asks for. */
const clickKind = (e: MouseEvent) => (e.shiftKey ? "range" : e.ctrlKey || e.metaKey ? "toggle" : "one");

/** One thumbnail. */
function Thumb({ store, state, pack, figure, id, index, warn, width, marks }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; id: string; index: number; warn: boolean; width: number; marks: ThumbMarks }) {
  const { ref, seen } = useSeen<HTMLButtonElement>();
  const record = state.slides[id];
  useEffect(() => {
    if (seen) void store.ensure(id);
  }, [seen, id, store, state.manifest]);
  const scale = width / (pack.canvas.w * PX_PER_PT);
  const current = state.current === id;
  return (
    <button
      ref={ref}
      draggable
      data-rail-slide={id}
      data-selected={marks.selected || undefined}
      onDragStart={(e) => marks.onDragStart(e, id)}
      onDragEnd={marks.onDragEnd}
      onClick={(e) => store.set((s) => clickSlide(s, id, clickKind(e)))}
      onContextMenu={() => !marks.selected && store.set((s) => clickSlide(s, id, "one"))}
      className={cn(
        "group block shrink-0 rounded-card p-[var(--thumb-pad)] text-left transition-[background-color,opacity] duration-[120ms]",
        current ? "bg-ash" : "hover:bg-whisper",
        marks.multi && marks.selected && "ring-1 ring-inset ring-ink",
        marks.dimmed && "opacity-45",
      )}
      aria-current={current ? "page" : undefined}
      aria-label={`Slide ${index + 1}, ${id}`}
    >
      <span data-thumb className="relative block outline outline-1 outline-line" style={{ width, height: (width * pack.canvas.h) / pack.canvas.w }}>
        {seen && record ? <SlideView spec={record.spec} error={record.error} scale={scale} env={slideEnv(store, state, pack, id, "thumb", figure)} /> : <span className="block size-full bg-paper" />}
        <span className="num absolute bottom-1 left-1 rounded-chip bg-surface/90 px-1 text-[10px] leading-[14px] text-ink-muted">{index + 1}</span>
        {warn ? <span className="absolute -right-1 -top-1 size-2 rounded-full bg-danger ring-2 ring-surface" aria-label="has warnings" /> : null}
      </span>
    </button>
  );
}

/**
 * The rail.
 *
 * @param props.warned - slide ids that carry an active warning.
 * @param props.open - whether the rail is open; a shut rail stays mounted off-screen.
 * @param props.thumbWidth - each thumbnail's width, which follows the rail's.
 */
export function Rail({ store, state, pack, figure, warned, open, thumbWidth }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; warned: Set<string>; open: boolean; thumbWidth: number }) {
  const list = useRef<HTMLDivElement>(null);
  const drop = useRailDrop(store, state, list);
  const selected = new Set(selectedIds(state));
  const dimmed = new Set(drop.dragging);
  const marksOf = (id: string): ThumbMarks => ({ selected: selected.has(id), multi: selected.size > 1, dimmed: dimmed.has(id), onDragStart: drop.start, onDragEnd: drop.end });
  return (
    <nav aria-label="Slides" aria-hidden={!open} onKeyDown={(e) => railKey(store, e)} className="pane glass bottom-[var(--panel-inset)] left-[var(--panel-inset)] top-[var(--panel-inset)] w-[var(--rail-w)] max-[900px]:z-[25]" style={paneStyle(open, "translateX(calc(-100% - 1.5rem))")}>
      <div className="pane-header" aria-hidden />
      <RailMenu store={store} count={selected.size}>
        <div ref={list} className="rail-list relative flex-1" {...drop.listProps}>
          {state.manifest.map((entry, i) => (
            <Thumb key={entry.id} store={store} state={state} pack={pack} figure={figure} id={entry.id} index={i} warn={warned.has(entry.id)} width={thumbWidth} marks={marksOf(entry.id)} />
          ))}
          <DropLine line={drop.line} />
        </div>
      </RailMenu>
    </nav>
  );
}

/** Keys that act on the rail's selection while it has focus: Shift+Arrow extends it, Escape collapses it. */
function railKey(store: DeckStore, e: KeyboardEvent): void {
  const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
  if (e.shiftKey && step) {
    e.preventDefault();
    e.stopPropagation();
    store.set((s) => extendSelection(s, step));
  } else if (e.key === "Escape" && selectedIds(store.get()).length > 1) {
    e.stopPropagation();
    store.set(collapseSelection);
  }
}
