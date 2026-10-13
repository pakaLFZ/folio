/**
 * Below 100% zoom the scene shows every slide of the deck stacked in one
 * scrollable column, the way Edge's PDF viewer shows pages below fit
 * (spec/chrome/zoom.md, 2026-10-13): the wheel scrolls through it and the
 * slide most in view becomes `current`, the same `current` the rail and the
 * keyboard drive, so the column scrolls to meet them. Only slides near the
 * viewport are drawn with their real content; the rest are same-size
 * placeholders, the windowing `Rail.tsx` already uses for its thumbnails, so
 * a long deck never mounts more than a window's worth of slides at once.
 * Column slides render in "thumb" mode: read-only, and never a source of
 * overflow measurement (that comes from the single-slide view and the print
 * page), so scrolling the column never triggers a re-measure. A click makes
 * a slide `current`; editing it resumes once zoom returns to 100%+.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Pack } from "@folio/core";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import type { DeckState, DeckStore } from "./deckState";
import { slideEnv, type FigureResolver } from "./slideEnv";

const GAP = 16;
const REACH_SCREENS = 1;

/** One slide's height in the column, including its trailing gap, at `scale` (`fit * zoom`). */
export function columnPitch(pack: Pack, scale: number): number {
  return pack.canvas.h * PX_PER_PT * scale + GAP;
}

/** One slide, drawn with its real content; the window around it decides whether it is mounted at all (a placeholder stands in otherwise). */
function Slot({ store, state, pack, figure, id, width, height }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; id: string; width: number; height: number }) {
  const record = state.slides[id];
  useEffect(() => void store.ensure(id), [id, store]);
  return (
    <div data-column-slide={id} data-current={state.current === id || undefined} className="mx-auto flex-none cursor-pointer bg-paper shadow-[var(--sheet-lift)] outline outline-1 outline-line" style={{ width, height, marginBottom: GAP }} onClick={() => store.set((s) => ({ ...s, current: id }))}>
      {record ? <SlideView spec={record.spec} error={record.error} scale={width / (pack.canvas.w * PX_PER_PT)} env={slideEnv(store, state, pack, id, "thumb", figure)} /> : null}
    </div>
  );
}

/**
 * The slides near the scrolled window, like `Rail.tsx`'s `useWindow`: the
 * first and last index within `REACH_SCREENS` screens of the viewport, kept
 * only while they change, and the index most centred, which becomes `current`
 * unless this very change came from `current` itself (an external move the
 * column still has to scroll to meet).
 */
function useColumnWindow(container: RefObject<HTMLDivElement | null>, count: number, pitch: number, height: number, current: string | null, ids: string[], onCurrent: (id: string) => void) {
  const [range, setRange] = useState({ first: 0, last: -1 });
  const movedBy = useRef(false);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || !count) return;
    const read = () => {
      const reach = el.clientHeight * REACH_SCREENS;
      const first = Math.max(0, Math.floor((el.scrollTop - reach) / pitch));
      const last = Math.min(count - 1, Math.ceil((el.scrollTop + el.clientHeight + reach) / pitch));
      setRange((r) => (r.first === first && r.last === last ? r : { first, last }));
      const mid = Math.min(count - 1, Math.max(0, Math.round((el.scrollTop + el.clientHeight / 2 - height / 2) / pitch)));
      const id = ids[mid];
      if (id && id !== current) {
        movedBy.current = true;
        onCurrent(id);
      }
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.addEventListener("scroll", read, { passive: true });
    return () => (ro.disconnect(), el.removeEventListener("scroll", read));
  }, [container, count, pitch, height, ids, current, onCurrent]);
  useEffect(() => {
    const el = container.current;
    if (!el || movedBy.current) {
      movedBy.current = false;
      return;
    }
    const idx = ids.indexOf(current ?? "");
    if (idx < 0) return;
    el.scrollTop = idx * pitch + height / 2 - el.clientHeight / 2;
  }, [current, container, pitch, height, ids]);
  return range;
}

/**
 * The column. `scale` is `fit * zoom`, under 1 by construction (Scene.tsx
 * only mounts this below 100%).
 *
 * @param containerRef - exposed so Scene.tsx can read `scrollTop` from it
 *   when picking the slide under the pointer on a ctrl+wheel step.
 */
export function ColumnScene({ store, state, pack, figure, scale, containerRef }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; scale: number; containerRef: RefObject<HTMLDivElement | null> }) {
  const width = pack.canvas.w * PX_PER_PT * scale;
  const height = pack.canvas.h * PX_PER_PT * scale;
  const pitch = columnPitch(pack, scale);
  const ids = state.manifest.map((m) => m.id);
  const onCurrent = (id: string) => store.set((s) => ({ ...s, current: id }));
  const range = useColumnWindow(containerRef, ids.length, pitch, height, state.current, ids, onCurrent);
  return (
    <div ref={containerRef} className="size-full overflow-y-auto overflow-x-hidden" data-column-scene>
      {ids.map((id, i) =>
        i < range.first || i > range.last ? (
          <div key={id} className="mx-auto" style={{ width, height, marginBottom: GAP }} />
        ) : (
          <Slot key={id} store={store} state={state} pack={pack} figure={figure} id={id} width={width} height={height} />
        ),
      )}
    </div>
  );
}
