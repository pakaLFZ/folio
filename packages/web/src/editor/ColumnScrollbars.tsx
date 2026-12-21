/**
 * The page column's scrollbars (spec/chrome/floating-chrome.md, 2026-12-13):
 * the column scrolls under the floating pills, so its own scrollbar would run
 * under them; it hides that one and draws these instead: a capsule thumb on a
 * colourless track just right of the page, running from below the top row to
 * above the sketch toolbar, and a horizontal one above the toolbar while a
 * page is wider than the scene. Drag a thumb to scroll; press the track to
 * jump there. A host that floats nothing over the column sets
 * `--column-bar-inset-top` and `--column-bar-inset-bottom` to shorten those
 * margins (0px: the bar runs the column's full height). The horizontal bar
 * follows the bottom one: it sits just below that end, and never closer than
 * `EDGE` px to the column's foot.
 */
import { useEffect, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { ColumnPad } from "./ColumnScene";

const BAR = 8;
const EDGE = 4;
const PAGE_GAP = 10;
const MIN_THUMB = 40;

interface Metrics {
  rect: DOMRect;
  top: number;
  left: number;
  scrollH: number;
  scrollW: number;
  clientH: number;
  clientW: number;
}

/** Follow the column's scroll position and size. */
function useMetrics(container: RefObject<HTMLDivElement | null>): Metrics | null {
  const [m, setM] = useState<Metrics | null>(null);
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const read = () => setM({ rect: el.getBoundingClientRect(), top: el.scrollTop, left: el.scrollLeft, scrollH: el.scrollHeight, scrollW: el.scrollWidth, clientH: el.clientHeight, clientW: el.clientWidth });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    el.addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => (ro.disconnect(), el.removeEventListener("scroll", read), removeEventListener("resize", read));
  }, [container]);
  return m;
}

/** The gap between the column's edge and an end of the vertical bar: the root's CSS variable `name` in px when set, else `fallback`. */
function barInset(name: string, fallback: number): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

/** One bar: its track along `length` px, the thumb for `offset` of `range` scrollable px. */
function Bar({ axis, x, y, length, view, total, offset, onScroll }: { axis: "y" | "x"; x: number; y: number; length: number; view: number; total: number; offset: number; onScroll: (to: number) => void }) {
  const range = total - view;
  if (range <= 1 || length <= MIN_THUMB) return null;
  const thumb = Math.max(MIN_THUMB, (length * view) / total);
  const at = ((length - thumb) * offset) / range;
  const perPx = range / (length - thumb);
  const along = (e: { clientX: number; clientY: number }) => (axis === "y" ? e.clientY : e.clientX);
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const start = along(e);
    const from = offset;
    const move = (m: PointerEvent) => onScroll(from + (along(m) - start) * perPx);
    const up = () => (removeEventListener("pointermove", move), removeEventListener("pointerup", up));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
  const jump = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onScroll((along(e) - (axis === "y" ? r.top : r.left) - thumb / 2) * perPx);
  };
  const track = axis === "y" ? { left: x, top: y, width: BAR, height: length } : { left: x, top: y, width: length, height: BAR };
  const knob = axis === "y" ? { top: at, height: thumb, width: BAR } : { left: at, width: thumb, height: BAR };
  return (
    <div data-chrome={`column-scrollbar-${axis}`} className="group fixed z-[15]" style={track} onPointerDown={jump}>
      <div className="absolute rounded-full bg-ink opacity-25 transition-opacity duration-[120ms] group-hover:opacity-40" style={knob} onPointerDown={drag} />
    </div>
  );
}

/** The column's two bars, placed from its box and the padding it scrolls under. */
export function ColumnScrollbars({ container, pad, pageWidth }: { container: RefObject<HTMLDivElement | null>; pad: ColumnPad; pageWidth: number }) {
  const m = useMetrics(container);
  if (!m) return null;
  const el = container.current;
  const pageRight = m.rect.left + pad.side + Math.max(0, (m.clientW - 2 * pad.side - pageWidth) / 2) + pageWidth - m.left;
  const x = Math.min(pageRight + PAGE_GAP, m.rect.right - BAR - EDGE);
  const top = barInset("--column-bar-inset-top", pad.top);
  const bottom = barInset("--column-bar-inset-bottom", pad.bottom);
  return (
    <>
      <Bar axis="y" x={x} y={m.rect.top + top} length={m.rect.height - top - bottom} view={m.clientH} total={m.scrollH} offset={m.top} onScroll={(to) => el && (el.scrollTop = to)} />
      <Bar axis="x" x={m.rect.left + pad.side} y={m.rect.bottom - Math.max(bottom - EDGE, BAR + EDGE)} length={m.rect.width - 2 * pad.side} view={m.clientW} total={m.scrollW} offset={m.left} onScroll={(to) => el && (el.scrollLeft = to)} />
    </>
  );
}
