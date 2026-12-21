/**
 * The scene: the deck as one continuous column of pages at every zoom
 * (spec/chrome/floating-chrome.md, 2026-12-13), each page fitted at 100% to
 * the space between the floating rail and panel and zoomed from there
 * (spec/chrome/zoom.md). The canvas is scaled as one piece; it is never
 * re-laid-out by the zoom.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Pack } from "@folio/core";
import { PX_PER_PT } from "../slide/measure";
import { ColumnScene } from "./ColumnScene";
import type { DeckState, DeckStore } from "./deckState";
import type { FigureResolver } from "./slideEnv";
import { useZoom, type Zoom } from "./useZoom";

const PAD = 28;
const TOP_ROW = 44;
const BOTTOM_ROW = 44;

/**
 * Follow an element's size.
 *
 * @returns a ref to attach and the element's current content size.
 */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry!.contentRect.width, h: entry!.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, size };
}

/**
 * Render the deck. The scene's padding is the room the rail, the panel and
 * the floating top row and sketch toolbar take (the page number floats and
 * takes none); a page is centred in what is left at fit, so at 100% it sits
 * clear of every floating button. The column scrolls natively in both x and
 * y at every zoom; `useZoom` zooms it and drags scroll it. The column mounts
 * only once the scene has a size: before that every slide fitted the window at
 * a near-zero scale, so the open fetched every slide and every figure on them
 * (spec/live/deck-open.md).
 *
 * @param props.insetLeft - room taken by the rail, in px.
 * @param props.insetRight - room taken by the panel, in px.
 * @param props.overlay - drawn over the slide in canvas coordinates.
 * @param props.cursor - the chosen tool's pointer, for the column's slides.
 * @param props.onZoom - the zoom's current value and reset, lifted to the top
 *   row's zoom chip (chrome.tsx) since it floats outside the scene.
 */
export function Scene({ store, state, pack, figure, insetLeft, insetRight, insetBottom, overlay, cursor, onZoom }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; insetLeft: number; insetRight: number; insetBottom: number; overlay?: ReactNode; cursor?: string; onZoom?: (zoom: Zoom) => void }) {
  const { ref, size } = useSize<HTMLElement>();
  const sheet = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const fit = Math.min(Math.max(40, size.w) / (pack.canvas.w * PX_PER_PT), Math.max(40, size.h) / (pack.canvas.h * PX_PER_PT));
  // Where the last zoom step was taken, so the column keeps that point of the page under it.
  const zoomAt = useRef<{ x: number; y: number } | null>(null);
  const onZoomAt = useCallback((x: number, y: number) => void (zoomAt.current = { x, y }), []);
  // The slide switching (rail, keys, inbox) never resets zoom or pan on its own; only the
  // free scene's own size changing does (spec/chrome/zoom.md, "What resets").
  const z = useZoom(ref, sheet, `${fit}`, onZoomAt);
  const { zoom, pan, reset, grabbing } = z;
  useEffect(() => onZoom?.(z), [zoom, reset, onZoom]);
  const room = { paddingLeft: insetLeft + PAD, paddingRight: insetRight + PAD, paddingTop: PAD + TOP_ROW, paddingBottom: insetBottom + PAD + BOTTOM_ROW };
  return (
    <main ref={ref} className="fixed inset-0 z-[0] flex overflow-hidden" style={room} data-pan-x={pan.x} data-pan-y={pan.y} onClick={(e) => e.target === e.currentTarget && store.set((s) => ({ ...s, selectedSlot: null }))} onDoubleClick={(e) => e.target === e.currentTarget && reset()}>
      {!size.w || !size.h ? null : state.manifest.length ? (
        <ColumnScene store={store} state={state} pack={pack} figure={figure} scale={fit * zoom} zoom={zoom} cursor={cursor} overlay={overlay} containerRef={column} zoomAt={zoomAt} pad={{ top: room.paddingTop, bottom: room.paddingBottom, side: PAD }} numberRoom={PAD + (size.w - pack.canvas.w * PX_PER_PT * fit * zoom) / 2} />
      ) : (
        <p className="m-auto text-ink-faint">This deck has no slides yet. Agents add them with folio new.</p>
      )}
      {grabbing ? <div data-pan-hand={grabbing} className="fixed inset-0" style={{ cursor: grabbing, zIndex: "var(--z-overlay)" }} /> : null}
    </main>
  );
}
