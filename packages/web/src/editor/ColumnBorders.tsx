/**
 * A selected table's inner column borders as drag handles
 * (spec/slides/tables.md, "Column widths"): each border takes the pointer in
 * a band BAND_PX screen px wide with the ew-resize cursor and draws nothing
 * until dragged. A drag redraws the slide with the new widths on every frame
 * (the store's preview), the two columns beside the border trading width;
 * the release writes `widths` once, Escape writes nothing.
 */
import { useEffect, useLayoutEffect, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { applySlidePatch, columnWidthsOf, slideLayout, slotPointer, tableStyleOf, WIDTHS_PATH, type Pack, type PatchOp, type SlideSpec } from "@folio/core";
import type { DeckStore } from "./deckState";
import { clearPreview } from "./boxPreview";
import { fractionsOf, minFraction, tradeWidths } from "./columnWidths";

const BAND_PX = 6;
const GUIDE_INK = "#0a84ff";

/** The drawn table in canvas pt: its frame, each column's width and each inner border's x. */
interface Drawn {
  y: number;
  w: number;
  h: number;
  cells: number[];
  borders: number[];
}

/** The table slot of a slide by name, or undefined when `name` is not a table drawn with a value. */
export function tableSlotOf(pack: Pack, spec: SlideSpec, name: string) {
  const root = spec.elements[spec.root];
  const slot = root ? slideLayout(pack, root.type, root.props)?.slots[name] : undefined;
  const value = root?.props[name];
  return slot?.role === "table" && value && typeof value === "object" ? { slot, value } : undefined;
}

/** Client px to canvas pt along x, through the layer's own rect. */
function scaleOf(svg: SVGSVGElement): { left: number; top: number; k: number } | null {
  const r = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  return vb?.width && r.width ? { left: r.left, top: r.top, k: vb.width / r.width } : null;
}

/** Read the table of a slot as drawn on the slide in view. */
function measure(svg: SVGSVGElement, name: string): Drawn | null {
  const table = document.querySelector(`main [data-slot="${CSS.escape(name)}"] table`);
  const row = table?.querySelector("tr");
  const s = scaleOf(svg);
  if (!table || !row || !s) return null;
  const t = table.getBoundingClientRect();
  const cells = Array.from(row.children, (c) => c.getBoundingClientRect());
  const r1 = (n: number) => Math.round(n * 100) / 100;
  return { y: r1((t.top - s.top) * s.k), w: r1(t.width * s.k), h: r1(t.height * s.k), cells: cells.map((c) => r1(c.width * s.k)), borders: cells.slice(0, -1).map((c) => r1((c.right - s.left) * s.k)) };
}

/** Keep the drawn table's geometry, read again after every render and whenever a column changes size. */
function useDrawn(svg: RefObject<SVGSVGElement | null>, name: string): Drawn | null {
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [, setTick] = useState(0);
  useLayoutEffect(() => {
    const next = svg.current ? measure(svg.current, name) : null;
    if (JSON.stringify(next) !== JSON.stringify(drawn)) setDrawn(next);
  });
  useEffect(() => {
    const row = document.querySelector(`main [data-slot="${CSS.escape(name)}"] table tr`);
    if (!row) return;
    const watch = new ResizeObserver(() => setTick((t) => t + 1));
    Array.from(row.children).forEach((c) => watch.observe(c));
    return () => watch.disconnect();
  }, [name, drawn?.cells.length]);
  return drawn;
}

/** The op that stores a table's widths. */
const widthsOp = (spec: SlideSpec, name: string, widths: number[]): PatchOp => ({ op: "add", path: slotPointer(spec, name) + WIDTHS_PATH, value: widths });

/** What a border drag needs: the deck, the table as drawn when it began, the border and the pointer's start. */
interface BorderDrag {
  store: DeckStore;
  pack: Pack;
  id: string;
  name: string;
  drawn: Drawn;
  border: number;
  /** Canvas pt per client px. */
  k: number;
  x0: number;
  onEnd: () => void;
}

/**
 * Drag one border until the pointer is released (one write of `widths`) or
 * Escape is pressed (nothing written); the slide shows the widths meanwhile.
 *
 * @returns false when the slide or its table is not loaded, and nothing starts.
 */
function dragBorder({ store, pack, id, name, drawn, border, k, x0, onEnd }: BorderDrag): boolean {
  const base = store.get().slides[id]?.spec;
  const found = base ? tableSlotOf(pack, base, name) : undefined;
  if (!base || !found) return false;
  const start = columnWidthsOf(found.value, drawn.cells.length) ?? fractionsOf(drawn.cells);
  const min = minFraction(tableStyleOf(pack, found.slot, found.value).style, drawn.w, drawn.cells.length);
  let widths = start;
  const move = (ev: PointerEvent) => {
    widths = tradeWidths(start, border, ((ev.clientX - x0) * k) / drawn.w, min);
    const next = applySlidePatch(base, [widthsOp(base, name, widths)]);
    if (next.ok) store.set((st) => ({ ...st, preview: { id, spec: next.spec } }));
  };
  const finish = (write: boolean) => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("keydown", escape, true);
    onEnd();
    const shown = store.get().preview;
    const now = store.get().slides[id];
    if (write && now?.spec && JSON.stringify(widths) !== JSON.stringify(start)) void store.patch(id, [widthsOp(now.spec, name, widths)], now.rev).finally(() => clearPreview(store, shown));
    else clearPreview(store);
  };
  const up = () => finish(true);
  const escape = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    finish(false);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("keydown", escape, true);
  return true;
}

/**
 * The borders of one selected table.
 *
 * @param props.svg - the shape layer, whose viewBox is the canvas in pt.
 * @param props.unit - one screen px in pt.
 */
export function ColumnBorders({ store, pack, id, name, svg, unit }: { store: DeckStore; pack: Pack; id: string; name: string; svg: RefObject<SVGSVGElement | null>; unit: number }) {
  const drawn = useDrawn(svg, name);
  const [dragging, setDragging] = useState<number | null>(null);
  if (!drawn || drawn.cells.length < 2) return null;
  const begin = (e: ReactPointerEvent<SVGRectElement>, border: number) => {
    const s = svg.current ? scaleOf(svg.current) : null;
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (!s || !dragBorder({ store, pack, id, name, drawn, border, k: s.k, x0: e.clientX, onEnd: () => setDragging(null) })) return;
    e.stopPropagation();
    e.preventDefault();
    setDragging(border);
  };
  const band = BAND_PX * unit;
  return (
    <g data-column-borders={name}>
      {drawn.borders.map((x, i) => (
        <g key={i}>
          {dragging === i ? <line data-column-guide="" x1={x} x2={x} y1={drawn.y} y2={drawn.y + drawn.h} stroke={GUIDE_INK} strokeWidth={unit} pointerEvents="none" /> : null}
          <rect data-shape-handle={`column-${i}`} aria-label={`Column ${i + 1} width`} x={x - band / 2} y={drawn.y} width={band} height={drawn.h} fill="transparent" pointerEvents="all" style={{ cursor: "ew-resize" }} onPointerDown={(e) => begin(e, i)} />
        </g>
      ))}
    </g>
  );
}
