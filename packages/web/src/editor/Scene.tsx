/**
 * The scene: the current slide, fitted to the space between the floating
 * rail and panel, and zoomed and panned from there (spec/chrome/zoom.md). The
 * canvas is scaled as one piece; it is never re-laid-out by the zoom.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Pack } from "@folio/core";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";
import type { DeckState, DeckStore } from "./deckState";
import { slideEnv, type FigureResolver } from "./slideEnv";
import { useZoom } from "./useZoom";

const PAD = 28;
const TOP_ROW = 44;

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
 * Render the current slide. The scene's padding is the room the rail, the
 * panel and the top row take; the slide is centred in what is left at fit,
 * and at fit or above, `useZoom`'s own pan offset (not the scene's native
 * scroll) translates it freely in both x and y.
 *
 * @param props.insetLeft - room taken by the rail, in px.
 * @param props.insetRight - room taken by the panel, in px.
 * @param props.overlay - drawn over the slide in canvas coordinates.
 */
export function Scene({ store, state, pack, figure, insetLeft, insetRight, insetBottom, overlay }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; insetLeft: number; insetRight: number; insetBottom: number; overlay?: ReactNode }) {
  const { ref, size } = useSize<HTMLElement>();
  const sheet = useRef<HTMLDivElement>(null);
  const id = state.current;
  const record = id ? state.slides[id] : undefined;
  const fit = Math.min(Math.max(40, size.w) / (pack.canvas.w * PX_PER_PT), Math.max(40, size.h) / (pack.canvas.h * PX_PER_PT));
  const { zoom, pan, reset, grabbing } = useZoom(ref, sheet, `${id}:${fit}`);
  const room = { paddingLeft: insetLeft + PAD, paddingRight: insetRight + PAD, paddingTop: PAD + TOP_ROW, paddingBottom: insetBottom + PAD };
  return (
    <main ref={ref} className="fixed inset-0 z-[0] flex overflow-hidden" style={room} data-pan-x={pan.x} data-pan-y={pan.y} onClick={(e) => e.target === e.currentTarget && store.set((s) => ({ ...s, selectedSlot: null }))} onDoubleClick={(e) => e.target === e.currentTarget && reset()}>
      {id && record ? (
        <div ref={sheet} className="m-auto flex-none bg-paper shadow-[var(--sheet-lift)] outline outline-1 outline-line" style={{ transform: `translate(${-pan.x}px, ${-pan.y}px)` }}>
          <SlideView spec={record.spec} error={record.error} scale={fit * zoom} env={slideEnv(store, state, pack, id, state.mode, figure)} overlay={overlay} />
        </div>
      ) : (
        <p className="m-auto text-ink-faint">{state.manifest.length ? "Loading slide" : "This deck has no slides yet. Agents add them with folio new."}</p>
      )}
      {grabbing ? <div data-pan-hand={grabbing} className="fixed inset-0" style={{ cursor: grabbing, zIndex: "var(--z-overlay)" }} /> : null}
      {zoom !== 1 ? <ZoomChip zoom={zoom} onReset={reset} left={insetLeft ? `calc(${insetLeft}px + var(--gutter))` : "var(--corner-x)"} bottom={`calc(${insetBottom}px + var(--corner-x))`} /> : null}
    </main>
  );
}

/** The zoom as a percentage of fit; a click returns to fit. Shown only when zoomed. */
function ZoomChip({ zoom, onReset, left, bottom }: { zoom: number; onReset: () => void; left: string; bottom: string }) {
  const percent = Math.round(zoom * 100);
  return (
    <Tip label="Back to fit (0)" side="top">
      <Button size="sm" className="glass num fixed px-2 text-[12px] text-ink-muted hover:text-ink" style={{ left, bottom, zIndex: "var(--z-overlay)" }} onClick={onReset} aria-label={`Zoom ${percent}%, back to fit`} data-chrome="zoom">
        {percent}%
      </Button>
    </Tip>
  );
}
