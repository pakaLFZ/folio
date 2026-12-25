/**
 * Below 100% zoom the scene shows every slide of the deck stacked in one
 * scrollable column, the way Edge's PDF viewer shows pages below fit
 * (spec/chrome/zoom.md, 2026-10-13): the wheel scrolls through it and the
 * slide most in view becomes `current`, the same `current` the rail and the
 * keyboard drive, so the column scrolls to meet them. Only slides near the
 * viewport are drawn with their real content; the rest are same-size
 * placeholders, the windowing `Rail.tsx` already uses for its thumbnails, so
 * a long deck never mounts more than a window's worth of slides at once.
 * The `current` slide is live, drawn in the editor's mode with the scene's
 * overlay (comment tools, shapes), so every tool works on it as on the single
 * slide; the others render in "thumb" mode: read-only, unselectable, and never
 * a source of overflow measurement, so scrolling the column never triggers a
 * re-measure. A click on one makes it `current` where it sits.
 */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import type { Pack } from "@folio/core";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import { slideModeOf, type DeckState, type DeckStore } from "./deckState";
import { useSlideEnvOf, type FigureResolver } from "./slideEnv";
import { useGlide } from "./useGlide";
import { PageNumber } from "./PageNumber";
import { ColumnScrollbars } from "./ColumnScrollbars";

const GAP = 16;
const REACH_SCREENS = 1;

/** One slide's height in the column, including its trailing gap, at `scale` (`fit * zoom`). */
export function columnPitch(pack: Pack, scale: number): number {
  return pack.canvas.h * PX_PER_PT * scale + GAP;
}

const TAKES_PRESS = "[data-slot], [contenteditable], button, input, select, textarea, a, [tabindex]";

/**
 * A press on blank space, on a page or between pages, leaves the text being
 * edited. The browser's own answer is to put the caret in the nearest text,
 * so a click under a page began an edit of its caption.
 */
function leaveText(e: MouseEvent): void {
  if (e.button !== 0 || e.defaultPrevented || !(e.target instanceof Element) || e.target.closest(TAKES_PRESS)) return;
  e.preventDefault();
  (document.activeElement as HTMLElement | null)?.blur?.();
  getSelection()?.removeAllRanges();
}

/** One slide, drawn with its real content; the window around it decides whether it is mounted at all (a placeholder stands in otherwise). */
function Slot({ store, state, pack, figure, id, page, numberRoom, width, height, cursor, overlay }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; id: string; page: number; numberRoom: number; width: number; height: number; cursor?: string; overlay?: ReactNode }) {
  const record = state.slides[id];
  const live = state.current === id;
  const env = useSlideEnvOf(store, state, pack, id, live ? slideModeOf(state.mode) : "thumb", figure);
  useEffect(() => void store.ensure(id), [id, store]);
  return (
    <div data-column-slide={id} data-current={live || undefined} className={`relative mx-auto flex-none bg-paper shadow-[var(--sheet-lift)] outline outline-1 outline-line${live ? "" : " select-none"}`} style={{ width, height, marginBottom: GAP, cursor: live ? undefined : (cursor ?? "default") }} onClick={() => live || store.set((s) => ({ ...s, current: id }))}>
      {record ? <SlideView spec={live && state.preview?.id === id ? state.preview.spec : record.spec} error={record.error} scale={width / (pack.canvas.w * PX_PER_PT)} env={env} overlay={live ? overlay : undefined} /> : null}
      <PageNumber page={page} room={numberRoom} />
    </div>
  );
}

/**
 * The slides near the scrolled window, like `Rail.tsx`'s `useWindow`: the
 * first and last index within `REACH_SCREENS` screens of the viewport, kept
 * only while they change, and the index most centred, which becomes `current`
 * when the user scrolls. A `current` set from outside (rail, keys, a click)
 * that is not wholly in view scrolls the column to centre it; the offset the
 * column is left at is pinned either way, so neither that scroll nor a clamped
 * one at either end of the deck (where a slide cannot reach the middle) hands
 * `current` to a neighbour.
 */
function useColumnWindow(container: RefObject<HTMLDivElement | null>, ids: string[], pitch: number, height: number, pad: ColumnPad, current: string | null, onCurrent: (id: string) => void) {
  const [range, setRange] = useState({ first: 0, last: -1 });
  const pinned = useRef<number | null>(null);
  const shownIdx = useRef(-1);
  const latest = useRef({ ids, current, onCurrent });
  latest.current = { ids, current, onCurrent };
  const count = ids.length;
  const free = (el: HTMLDivElement) => el.clientHeight - pad.top - pad.bottom;
  const middle = (el: HTMLDivElement) => Math.min(count - 1, Math.max(0, Math.round((el.scrollTop + free(el) / 2 - height / 2) / pitch)));
  const idx = ids.indexOf(current ?? "");
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || idx < 0) return;
    const changed = shownIdx.current !== idx;
    shownIdx.current = idx;
    if (!changed || (middle(el) === idx && pinned.current === null)) return;
    const top = idx * pitch - el.scrollTop;
    if (top < -1 || top + height > free(el) + 1) el.scrollTop = idx * pitch + height / 2 - free(el) / 2;
    pinned.current = el.scrollTop;
  }, [idx, container, pitch, height, pad.top, pad.bottom]);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || !count) return;
    const read = () => {
      const reach = el.clientHeight * REACH_SCREENS;
      const first = Math.max(0, Math.floor((el.scrollTop - reach) / pitch));
      const last = Math.min(count - 1, Math.ceil((el.scrollTop + el.clientHeight + reach) / pitch));
      setRange((r) => (r.first === first && r.last === last ? r : { first, last }));
      if (pinned.current !== null && Math.abs(el.scrollTop - pinned.current) < 1) return;
      pinned.current = null;
      const { ids, current, onCurrent } = latest.current;
      const id = ids[middle(el)];
      if (id && id !== current) onCurrent(id);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.addEventListener("scroll", read, { passive: true });
    return () => (ro.disconnect(), el.removeEventListener("scroll", read));
  }, [container, count, pitch, height, pad.top, pad.bottom]);
  return range;
}

/** The scene's top, bottom and side padding, in px: the column scrolls through the top and bottom under the floating rows, a slide at rest sits inside them, and the page numbers may stand in the sides. */
export interface ColumnPad {
  top: number;
  bottom: number;
  side: number;
}

/**
 * The column, the scene's one view at every zoom (2026-12-13): `scale` is
 * `fit * zoom`; a page wider than the scene scrolls across as well as down.
 *
 * @param containerRef - exposed so Scene.tsx can read `scrollTop` from it
 *   when picking the slide under the pointer on a ctrl+wheel step.
 */
/**
 * After a zoom step, keep the point of the page that was under the pointer (or
 * the view's centre, for a key) under it: the same page, the same fraction
 * down and across it. When the pages change size without a zoom (the scene
 * measured at load, a pane opened, the window resized), centre the current
 * page again, so an address naming a slide opens on it.
 */
function useZoomAnchor(container: RefObject<HTMLDivElement | null>, zoomAt: RefObject<{ x: number; y: number } | null>, zoom: number, width: number, height: number, pad: ColumnPad, currentIdx: number): void {
  const last = useRef({ zoom, width, height });
  useLayoutEffect(() => {
    const el = container.current;
    const before = last.current;
    last.current = { zoom, width, height };
    if (!el || before.width === width) return;
    if (before.zoom === zoom) {
      if (currentIdx >= 0) el.scrollTop = currentIdx * (height + GAP) + height / 2 - (el.clientHeight - pad.top - pad.bottom) / 2;
      return;
    }
    const r = el.getBoundingClientRect();
    const at = zoomAt.current ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    zoomAt.current = null;
    const [ax, ay] = [at.x - r.left, at.y - r.top];
    const y = el.scrollTop + ay - pad.top;
    const page = Math.max(0, Math.floor(y / (before.height + GAP)));
    const down = Math.min(y - page * (before.height + GAP), before.height) / before.height;
    const inner = el.clientWidth - 2 * pad.side;
    const left = (w: number) => pad.side + Math.max(0, (inner - w) / 2);
    const across = (el.scrollLeft + ax - left(before.width)) / before.width;
    el.scrollTop = page * (height + GAP) + down * height + pad.top - ay;
    el.scrollLeft = left(width) + across * width - ax;
  }, [container, zoomAt, zoom, width, height, pad.top, pad.side, currentIdx]);
}

export function ColumnScene({ store, state, pack, figure, scale, cursor, overlay, containerRef, zoomAt, zoom, pad, numberRoom }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; scale: number; zoom: number; cursor?: string; overlay?: ReactNode; containerRef: RefObject<HTMLDivElement | null>; zoomAt: RefObject<{ x: number; y: number } | null>; pad: ColumnPad; numberRoom: number }) {
  const width = pack.canvas.w * PX_PER_PT * scale;
  const height = pack.canvas.h * PX_PER_PT * scale;
  const pitch = columnPitch(pack, scale);
  const ids = state.manifest.map((m) => m.id);
  const onCurrent = (id: string) => store.set((s) => ({ ...s, current: id }));
  useZoomAnchor(containerRef, zoomAt, zoom, width, height, pad, ids.indexOf(state.current ?? ""));
  const range = useColumnWindow(containerRef, ids, pitch, height, pad, state.current, onCurrent);
  const { keyOf } = store.pages;
  useGlide(containerRef, "data-column-slide", ids.map((id, slot) => ({ id, key: keyOf(id), slot })), pitch);
  return (
    <>
      <div ref={containerRef} onMouseDown={state.mode === "edit" ? leaveText : undefined} className="flex-none overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ width: `calc(100% + ${2 * pad.side}px)`, height: `calc(100% + ${pad.top + pad.bottom}px)`, margin: `${-pad.top}px ${-pad.side}px ${-pad.bottom}px`, padding: `${pad.top}px ${pad.side}px ${pad.bottom}px` }} data-column-scene>
        {ids.map((id, i) =>
          i < range.first || i > range.last ? (
            <div key={keyOf(id)} className="mx-auto" style={{ width, height, marginBottom: GAP }} />
          ) : (
            <Slot key={keyOf(id)} store={store} state={state} pack={pack} figure={figure} id={id} page={i + 1} numberRoom={numberRoom} width={width} height={height} cursor={cursor} overlay={overlay} />
          ),
        )}
      </div>
      <ColumnScrollbars container={containerRef} pad={pad} pageWidth={width} />
    </>
  );
}
