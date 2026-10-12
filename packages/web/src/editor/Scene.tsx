/**
 * The scene: the current slide, as large as the space between the floating
 * rail and panel allows. The canvas is scaled as one piece; it is never
 * re-laid-out by the zoom.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Pack } from "@folio/core";
import { SlideView } from "../slide/SlideView";
import { PX_PER_PT } from "../slide/measure";
import type { DeckState, DeckStore } from "./deckState";
import { slideEnv, type FigureResolver } from "./slideEnv";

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
 * Render the current slide.
 *
 * @param props.insetLeft - room taken by the rail, in px.
 * @param props.insetRight - room taken by the panel, in px.
 * @param props.overlay - drawn over the slide in canvas coordinates.
 */
export function Scene({ store, state, pack, figure, insetLeft, insetRight, insetBottom, overlay }: { store: DeckStore; state: DeckState; pack: Pack; figure: FigureResolver; insetLeft: number; insetRight: number; insetBottom: number; overlay?: ReactNode }) {
  const { ref, size } = useSize<HTMLDivElement>();
  const id = state.current;
  const record = id ? state.slides[id] : undefined;
  const pad = 28;
  const availW = Math.max(40, size.w - insetLeft - insetRight - pad * 2);
  const availH = Math.max(40, size.h - insetBottom - pad * 2 - 44);
  const scale = Math.min(availW / (pack.canvas.w * PX_PER_PT), availH / (pack.canvas.h * PX_PER_PT));
  const mode = state.mode === "edit" ? "edit" : state.mode === "comment" ? "comment" : "view";
  return (
    <main ref={ref} className="fixed inset-0 z-[0]" onClick={(e) => e.target === e.currentTarget && store.set((s) => ({ ...s, selectedSlot: null }))}>
      <div className="absolute flex items-center justify-center" style={{ left: insetLeft + pad, right: insetRight + pad, top: pad + 44, bottom: insetBottom + pad }}>
        {id && record ? (
          <div className="bg-paper shadow-[var(--sheet-lift)] outline outline-1 outline-line">
            <SlideView spec={record.spec} error={record.error} scale={scale} env={slideEnv(store, state, pack, id, mode, figure)} overlay={overlay} />
          </div>
        ) : (
          <p className="text-ink-faint">{state.manifest.length ? "Loading slide" : "This deck has no slides yet. Agents add them with folio new."}</p>
        )}
      </div>
    </main>
  );
}
