/**
 * The deck rail: every slide as a thumbnail, drawn live only within three
 * slots of the visible window; the rest are same-size empty cards. Click selects one slide, Ctrl/Cmd+click toggles one, Shift+click
 * selects a range; dragging lifts the selection as a stack of cards, right-click opens the slide
 * menu. A danger dot marks a slide with an active warning; an ink mark at the
 * top-left corner, a slide an open questionnaire points at.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";
import type { Pack } from "@folio/core";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import { cn } from "../ui/cn";
import { paneStyle } from "./chrome";
import type { DeckState, DeckStore } from "./deckState";
import { nearSpan, numberAt } from "./railGap";
import { slotGrid } from "./railGrid";
import { RailMenu } from "./RailMenu";
import { clickSlide, collapseSelection, extendSelection, selectedIds } from "./railSelection";
import { RailStack } from "./RailStack";
import { useSlideEnvOf, type FigureResolver } from "./slideEnv";
import { useGlide } from "./useGlide";
import { useRailDrag } from "./useRailDrag";

const REACH = 3;

/**
 * The slots the list shows, from the first to the last partly visible one.
 *
 * @returns the window, updated as the list scrolls or resizes.
 */
function useWindow(list: RefObject<HTMLDivElement | null>, count: number) {
  const [view, setView] = useState({ first: 0, last: 0 });
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const read = () => {
      const { top, pitch } = slotGrid(el);
      const first = Math.floor((el.scrollTop - top) / pitch);
      const last = Math.floor((el.scrollTop + el.clientHeight - top) / pitch);
      setView((v) => (v.first === first && v.last === last ? v : { first, last }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.addEventListener("scroll", read, { passive: true });
    return () => (ro.disconnect(), el.removeEventListener("scroll", read));
  }, [list, count]);
  return view;
}

/**
 * Whether two frames have been painted since the rail mounted: thumbnails are
 * drawn only then, so a deck's first paint carries its current slide alone and
 * the rail fills in right after (spec/live/deck-open.md).
 *
 * @returns false until the first slide has had its paint.
 */
function useAfterFirstPaint(): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setPainted(true))));
    return () => cancelAnimationFrame(frame);
  }, []);
  return painted;
}

/**
 * Keep the current slide's thumbnail in view: whenever another slide becomes
 * current (the page column scrolled, a key, a click), scroll the list the least
 * that shows the whole thumbnail; a thumbnail already in view leaves the list
 * still, and so does a change of order, which may be made far from it.
 */
function useFollowCurrent(list: RefObject<HTMLDivElement | null>, index: number, key: string, open: boolean): void {
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || index < 0 || !open) return;
    const { top, pitch, height } = slotGrid(el);
    const start = top + index * pitch;
    if (start < el.scrollTop) el.scrollTop = start - top;
    else if (start + height > el.scrollTop + el.clientHeight) el.scrollTop = start + height - el.clientHeight + top;
  }, [list, key, open]);
}

/** How a thumbnail is marked and placed, and what a press on it does. */
interface ThumbMarks {
  selected: boolean;
  multi: boolean;
  lifted: boolean;
  /** Whether the others are making room: they slide then, and are simply placed otherwise. */
  sliding: boolean;
  shift: number;
  drawn: boolean;
  /** Its page number; while a stack is held, the one it would have if the stack were let go. */
  number: number;
  onPress: (e: PointerEvent, id: string) => void;
}

/** What a click with these modifier keys asks for. */
const clickKind = (e: MouseEvent) => (e.shiftKey ? "range" : e.ctrlKey || e.metaKey ? "toggle" : "one");

interface ThumbSlideProps { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; id: string; width: number }

/** A slide drawn at the thumbnails' size. */
function ThumbSlide({ store, state, pack, figure, id, width }: ThumbSlideProps) {
  const record = state.slides[id];
  const env = useSlideEnvOf(store, state, pack, id, "thumb", figure);
  return record ? <SlideView spec={record.spec} error={record.error} scale={width / (pack.canvas.w * PX_PER_PT)} env={env} /> : <span data-empty className="block size-full bg-paper" />;
}

/** One thumbnail. */
function Thumb({ store, state, pack, figure, id, warn, ask, width, marks }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; id: string; warn: boolean; ask: boolean; width: number; marks: ThumbMarks }) {
  const seen = marks.drawn;
  useEffect(() => {
    if (seen) void store.ensure(id);
  }, [seen, id, store, state.manifest]);
  const current = state.current === id;
  return (
    <button
      data-rail-slide={id}
      data-selected={marks.selected || undefined}
      data-lifted={marks.lifted || undefined}
      data-sliding={marks.sliding || undefined}
      style={marks.shift ? { transform: `translateY(${marks.shift}px)` } : undefined}
      onPointerDown={(e) => marks.onPress(e, id)}
      onClick={(e) => store.set((s) => clickSlide(s, id, clickKind(e)))}
      onContextMenu={() => !marks.selected && store.set((s) => clickSlide(s, id, "one"))}
      className={cn(
        "rail-thumb group block shrink-0 rounded-card p-[var(--thumb-pad)] text-left",
        current ? "bg-ash" : "hover:bg-whisper",
        marks.multi && marks.selected && "ring-1 ring-inset ring-ink",
        marks.lifted && "opacity-0",
      )}
      aria-current={current ? "page" : undefined}
      aria-label={`Slide ${marks.number}, ${id}`}
    >
      <span data-thumb className={cn("relative block outline", current ? "outline-2 outline-offset-1 outline-ink" : "outline-1 outline-line")} style={{ width, height: (width * pack.canvas.h) / pack.canvas.w }}>
        {seen ? <ThumbSlide store={store} state={state} pack={pack} figure={figure} id={id} width={width} /> : <span data-empty className="block size-full bg-paper" />}
        <span data-thumb-number className={cn("matte num absolute bottom-1.5 left-1.5 min-w-6 rounded-chip px-1.5 shadow-none text-center text-[13px] leading-5", current ? "font-semibold text-ink" : "font-medium text-ink-muted")}>{marks.number}</span>
        {ask ? <span data-asked className="absolute -left-1 -top-1 size-2 rounded-full bg-ink ring-2 ring-surface" aria-label="has an open question" /> : null}
        {warn ? <span className="absolute -right-1 -top-1 size-2 rounded-full bg-danger ring-2 ring-surface" aria-label="has warnings" /> : null}
      </span>
    </button>
  );
}

/**
 * The rail.
 *
 * @param props.warned - slide ids that carry an active warning.
 * @param props.asked - slide ids an open questionnaire points at.
 * @param props.open - whether the rail is open; a shut rail stays mounted off-screen.
 * @param props.thumbWidth - each thumbnail's width, which follows the rail's.
 */
export function Rail({ store, state, pack, figure, warned, asked, open, thumbWidth }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; warned: Set<string>; asked?: Set<string>; open: boolean; thumbWidth: number }) {
  const list = useRef<HTMLDivElement>(null);
  const { drag, slots, press, landed } = useRailDrag(store, state.manifest.map((m) => m.id), list);
  const view = useWindow(list, state.manifest.length);
  const painted = useAfterFirstPaint();
  useFollowCurrent(list, state.manifest.findIndex((m) => m.id === state.current), store.pages.keyOf(state.current ?? ""), open);
  const selected = new Set(selectedIds(state));
  const pitch = list.current ? slotGrid(list.current).pitch : 0;
  const { keyOf } = store.pages;
  const held = new Set(drag ? (drag.landing ? drag.cards : drag.ids) : []);
  useGlide(list, "data-rail-slide", state.manifest.map((m, i) => ({ id: m.id, key: keyOf(m.id), slot: slots?.get(m.id) ?? i, held: held.has(m.id) })), pitch, { now: !!slots, seen: drag?.seen });
  const marksOf = (id: string, index: number): ThumbMarks => {
    const slot = slots?.get(id) ?? index;
    return {
      selected: selected.has(id),
      multi: selected.size > 1,
      lifted: held.has(id),
      sliding: !!slots,
      shift: (slot - index) * pitch,
      drawn: painted && nearSpan(slot, view.first, view.last, REACH),
      number: drag && slots ? numberAt(slot, drag.gap, drag.ids.length) : index + 1,
      onPress: press,
    };
  };
  return (
    <nav aria-label="Slides" aria-hidden={!open} onKeyDown={(e) => railKey(store, e)} className="pane glass bottom-[var(--panel-inset)] left-[var(--panel-inset)] top-[var(--panel-inset)] w-[var(--rail-w)] max-[900px]:z-[25]" style={paneStyle(open, "translateX(calc(-100% - 1.5rem))")}>
      <div className="pane-header" aria-hidden />
      <RailMenu store={store} count={selected.size}>
        <div ref={list} className="rail-list relative flex-1">
          {state.manifest.map((entry, i) => (
            <Thumb key={keyOf(entry.id)} store={store} state={state} pack={pack} figure={figure} id={entry.id} warn={warned.has(entry.id)} ask={!!asked?.has(entry.id)} width={thumbWidth} marks={marksOf(entry.id, i)} />
          ))}
        </div>
      </RailMenu>
      {drag ? <RailStack drag={drag} list={list} size={{ w: thumbWidth, h: (thumbWidth * pack.canvas.h) / pack.canvas.w }} onLanded={landed} draw={(id) => <ThumbSlide store={store} state={state} pack={pack} figure={figure} id={id} width={thumbWidth} />} /> : null}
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
