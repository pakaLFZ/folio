/**
 * The shape layer over the slide in Edit, in canvas pt: with a shape tool a
 * drag draws a shape; with the Cursor tool each shape takes the press on its
 * body, and the selected one shows its frame and handles. Pointer positions go
 * through the canvas's own transform, so zoom and pan never shift them. The
 * shapes themselves are drawn by the slide renderer; this layer draws only
 * the drag's outline, the selection and the hit areas.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { useSlideEnv } from "../slide/env";
import { PX_PER_PT } from "../slide/measure";
import type { DeckState, DeckStore } from "./deckState";
import { drawnShape, endDragged, endpoints, fitted, HANDLES, insertOps, isLinear, moved, nextShapeName, placeOps, propsOf, resized, shapesOf, type End, type Handle, type Pt, type Shape, type ShapeKind } from "./shapeModel";
import { writeShape } from "./shapeWrites";

type Drag =
  | { kind: "draw"; tool: ShapeKind; a: Pt; b: Pt; shift: boolean }
  | { kind: "move"; name: string; a: Pt; b: Pt }
  | { kind: "resize"; name: string; handle: Handle; b: Pt; shift: boolean }
  | { kind: "end"; name: string; end: End; b: Pt; shift: boolean };

const FRAME_INK = "#111111";
const HALO = "#ffffff";
const HANDLE_PX = 8;
const HIT_PX = 12;
const CURSORS: Record<Handle, string> = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize" };

/** A pointer position in canvas pt. */
function toCanvas(svg: SVGSVGElement, e: { clientX: number; clientY: number }): Pt {
  const m = svg.getScreenCTM();
  if (!m) return [0, 0];
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
}

/** What a drag in progress turns a shape into. */
function change(drag: Exclude<Drag, { kind: "draw" }>): (s: Shape) => Shape {
  if (drag.kind === "move") return (s) => moved(s, drag.b[0] - drag.a[0], drag.b[1] - drag.a[1]);
  if (drag.kind === "resize") return (s) => resized(s, drag.handle, drag.b, drag.shift);
  return (s) => endDragged(s, drag.end, drag.b, drag.shift);
}

/** The shape a drag would leave, for its outline. */
function dragged(drag: Drag, shapes: Shape[]): Shape | null {
  if (drag.kind === "draw") {
    const made = drawnShape(drag.tool, drag.a, drag.b, drag.shift);
    return made ? { name: "", ...made } : null;
  }
  const shape = shapes.find((s) => s.name === drag.name);
  return shape ? change(drag)(shape) : null;
}

/** Write what a finished drag made: a new shape, or the shape's new place. */
function finish(store: DeckStore, id: string, drag: Drag): void {
  if (drag.kind === "draw") {
    const made = drawnShape(drag.tool, drag.a, drag.b, drag.shift);
    const spec = store.get().slides[id]?.spec;
    if (!made || !spec) return;
    const name = nextShapeName(propsOf(spec));
    const content = fitted({ ...store.get().shapeNext, ...made.content });
    void writeShape(store, id, name, (now) => insertOps(now, name, made.box, content));
    return store.set((s) => ({ ...s, shapeTool: false, selectedSlot: name }));
  }
  if (drag.kind === "move" && Math.hypot(drag.b[0] - drag.a[0], drag.b[1] - drag.a[1]) < 0.5) return;
  const apply = change(drag);
  void writeShape(store, id, drag.name, (now) => {
    const shape = shapesOf(propsOf(now)).find((s) => s.name === drag.name);
    return shape ? placeOps(now, apply(shape)) : [];
  });
}

/**
 * The drag in progress, followed on the window so it survives leaving the slide.
 *
 * @returns the drag and a way to start one.
 */
function useShapeDrag(svg: RefObject<SVGSVGElement | null>, store: DeckStore, id: string | null) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const latest = useRef(drag);
  latest.current = drag;
  const active = drag !== null;
  useEffect(() => {
    if (!active) return;
    const move = (e: PointerEvent) => {
      const d = latest.current;
      if (d && svg.current) setDrag({ ...d, b: toCanvas(svg.current, e), shift: e.shiftKey } as Drag);
    };
    const up = () => {
      const d = latest.current;
      setDrag(null);
      if (d && id) finish(store, id, d);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setDrag(null);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", escape, true);
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("keydown", escape, true);
    };
  }, [active, id, store, svg]);
  const begin = (e: ReactPointerEvent, start: (p: Pt) => Drag) => {
    if (e.button !== 0 || !svg.current) return;
    e.stopPropagation();
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    setDrag(start(toCanvas(svg.current, e)));
  };
  return { drag, begin };
}

/**
 * The layer.
 *
 * @param props.store - the deck store.
 * @param props.state - the deck state.
 */
export function ShapeLayer({ store, state }: { store: DeckStore; state: DeckState }) {
  const env = useSlideEnv();
  const svg = useRef<SVGSVGElement>(null);
  const id = state.current;
  const spec = id ? state.slides[id]?.spec : null;
  const shapes = useMemo(() => (spec ? shapesOf(propsOf(spec)) : []), [spec]);
  const { drag, begin } = useShapeDrag(svg, store, id);
  useDeselectOutside(store, state.selectedSlot !== null && shapes.some((s) => s.name === state.selectedSlot));
  if (state.mode !== "edit" || !id) return null;
  const tool = state.shapeTool ? (state.shapeNext?.kind ?? "rect") : null;
  const unit = 1 / ((env.scale ?? 1) * PX_PER_PT);
  const outline = drag ? dragged(drag, shapes) : null;
  const selected = (drag && drag.kind !== "draw" ? outline : null) ?? shapes.find((s) => s.name === state.selectedSlot);
  const select = (name: string) => store.set((s) => ({ ...s, selectedSlot: name }));
  return (
    <svg ref={svg} data-shape-layer="" data-shape-tool={tool ?? undefined} viewBox={`0 0 ${env.pack.canvas.w} ${env.pack.canvas.h}`} width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: tool ? "all" : "none", cursor: tool ? "crosshair" : undefined }} onPointerDown={(e) => tool && begin(e, (p) => ({ kind: "draw", tool, a: p, b: p, shift: e.shiftKey }))}>
      {tool ? null : shapes.map((s) => <HitArea key={s.name} shape={s} unit={unit} onDown={(e) => (select(s.name), begin(e, (p) => ({ kind: "move", name: s.name, a: p, b: p })))} />)}
      {drag?.kind === "draw" && outline ? <Outline shape={outline} unit={unit} /> : null}
      {selected ? <Selection shape={selected} unit={unit} onHandle={(e, handle) => begin(e, (p) => ({ kind: "resize", name: selected.name, handle, b: p, shift: e.shiftKey }))} onEnd={(e, end) => begin(e, (p) => ({ kind: "end", name: selected.name, end, b: p, shift: e.shiftKey }))} /> : null}
    </svg>
  );
}

/** A press anywhere on the slide outside a shape, or its handles, deselects the shape. */
function useDeselectOutside(store: DeckStore, shapeSelected: boolean): void {
  useEffect(() => {
    if (!shapeSelected) return;
    const down = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest(".folio-slide") && !target.closest("[data-shape-hit],[data-shape-handle]")) store.set((s) => ({ ...s, selectedSlot: null }));
    };
    addEventListener("pointerdown", down, true);
    return () => removeEventListener("pointerdown", down, true);
  }, [store, shapeSelected]);
}

/** The invisible body that takes a press on a shape. */
function HitArea({ shape, unit, onDown }: { shape: Shape; unit: number; onDown: (e: ReactPointerEvent) => void }) {
  const [x, y, w, h] = shape.box;
  const common = { "data-shape-hit": shape.name, onPointerDown: onDown, style: { cursor: "move" } };
  if (isLinear(shape.content.kind)) {
    const { from, to } = endpoints(shape);
    return <line {...common} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke="transparent" strokeWidth={HIT_PX * unit} pointerEvents="stroke" />;
  }
  if (shape.content.kind === "ellipse") return <ellipse {...common} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="transparent" pointerEvents="all" />;
  return <rect {...common} x={x} y={y} width={w} height={h} fill="transparent" pointerEvents="all" />;
}

/** The outline of a shape being drawn. */
function Outline({ shape, unit }: { shape: Shape; unit: number }) {
  const [x, y, w, h] = shape.box;
  const stroke = { stroke: FRAME_INK, strokeWidth: unit, strokeDasharray: `${4 * unit} ${3 * unit}`, fill: "none" };
  if (isLinear(shape.content.kind)) {
    const { from, to } = endpoints(shape);
    return <line data-shape-outline="" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} {...stroke} />;
  }
  if (shape.content.kind === "ellipse") return <ellipse data-shape-outline="" cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...stroke} />;
  return <rect data-shape-outline="" x={x} y={y} width={w} height={h} {...stroke} />;
}

/** One square handle, a white fill in an ink ring, the same size at any zoom. */
function Grip({ at, unit, name, cursor, onDown }: { at: Pt; unit: number; name: string; cursor: string; onDown: (e: ReactPointerEvent) => void }) {
  const side = HANDLE_PX * unit;
  return <rect data-shape-handle={name} x={at[0] - side / 2} y={at[1] - side / 2} width={side} height={side} fill={HALO} stroke={FRAME_INK} strokeWidth={unit} pointerEvents="all" style={{ cursor }} onPointerDown={onDown} />;
}

/** Where each box handle sits. */
function handleAt(handle: Handle, [x, y, w, h]: Shape["box"]): Pt {
  const hx = handle.includes("w") ? x : handle.includes("e") ? x + w : x + w / 2;
  const hy = handle.includes("n") ? y : handle.includes("s") ? y + h : y + h / 2;
  return [hx, hy];
}

/** The selected shape's frame and handles: eight on a box, one at each end of an arrow or line. */
function Selection({ shape, unit, onHandle, onEnd }: { shape: Shape; unit: number; onHandle: (e: ReactPointerEvent, h: Handle) => void; onEnd: (e: ReactPointerEvent, end: End) => void }) {
  const [x, y, w, h] = shape.box;
  if (isLinear(shape.content.kind)) {
    const { from, to } = endpoints(shape);
    return (
      <g data-shape-selected={shape.name}>
        <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={FRAME_INK} strokeWidth={unit} strokeDasharray={`${4 * unit} ${3 * unit}`} pointerEvents="none" />
        <Grip at={from} unit={unit} name="from" cursor="crosshair" onDown={(e) => onEnd(e, "from")} />
        <Grip at={to} unit={unit} name="to" cursor="crosshair" onDown={(e) => onEnd(e, "to")} />
      </g>
    );
  }
  return (
    <g data-shape-selected={shape.name}>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={HALO} strokeWidth={3 * unit} pointerEvents="none" />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={FRAME_INK} strokeWidth={unit} pointerEvents="none" />
      {HANDLES.map((handle) => <Grip key={handle} at={handleAt(handle, shape.box)} unit={unit} name={handle} cursor={CURSORS[handle]} onDown={(e) => onHandle(e, handle)} />)}
    </g>
  );
}
