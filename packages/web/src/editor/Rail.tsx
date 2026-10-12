/**
 * The deck rail: every slide as a live thumbnail, drawn only once it scrolls
 * into view. Drag a thumbnail to reorder; a danger dot marks a slide with an
 * active warning.
 */
import { useEffect, useRef, useState } from "react";
import type { Pack } from "@folio/core";
import { api } from "../api";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import { cn } from "../ui/cn";
import { paneStyle } from "./chrome";
import type { DeckState, DeckStore } from "./deckState";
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

/** One thumbnail. */
function Thumb({ store, state, pack, figure, id, index, warn, width, onDrop }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; id: string; index: number; warn: boolean; width: number; onDrop: (dragged: string, index: number) => void }) {
  const { ref, seen } = useSeen<HTMLButtonElement>();
  const record = state.slides[id];
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (seen) void store.ensure(id);
  }, [seen, id, store, state.manifest]);
  const scale = width / (pack.canvas.w * PX_PER_PT);
  const current = state.current === id;
  return (
    <button
      ref={ref}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/folio-slide", id)}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => (setOver(false), onDrop(e.dataTransfer.getData("text/folio-slide"), index))}
      onClick={() => store.set((s) => ({ ...s, current: id, selectedSlot: null }))}
      className={cn("group block shrink-0 rounded-card p-[var(--thumb-pad)] text-left transition-colors duration-[120ms]", current ? "bg-ash" : "hover:bg-whisper", over && "outline outline-1 outline-line-strong")}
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
  const onDrop = (dragged: string, index: number) => {
    if (dragged) void api.reorder(state.token, dragged, index);
  };
  return (
    <nav aria-label="Slides" aria-hidden={!open} className="pane glass bottom-[var(--panel-inset)] left-[var(--panel-inset)] top-[var(--panel-inset)] w-[var(--rail-w)] max-[900px]:z-[25]" style={paneStyle(open, "translateX(calc(-100% - 1.5rem))")}>
      <div className="pane-header" aria-hidden />
      <div className="rail-list flex-1">
        {state.manifest.map((entry, i) => (
          <Thumb key={entry.id} store={store} state={state} pack={pack} figure={figure} id={entry.id} index={i} warn={warned.has(entry.id)} width={thumbWidth} onDrop={onDrop} />
        ))}
      </div>
    </nav>
  );
}
