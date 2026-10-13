/**
 * What the shape layer draws: the hit areas that take a press on a shape or a
 * text box's edge, the outline of a drag, the selection frame with its
 * handles, and the alignment guides. Every size is screen px at any zoom
 * (`unit` is one screen px in pt).
 */
import type { PointerEvent as ReactPointerEvent } from "react";
import { endpoints, HANDLES, isLinear, type End, type Handle, type Pt, type Shape } from "./shapeModel";
import type { Guide } from "./snap";

const FRAME_INK = "#111111";
const HALO = "#ffffff";
const GUIDE_INK = "#0a84ff";
const HANDLE_PX = 8;
const HIT_PX = 12;
const EDGE_PX = 6;
/** How far outside a text's box its frame, edge band and handles sit, so none of them covers the text. */
export const TEXT_GAP_PX = 4;
const CURSORS: Record<Handle, string> = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize" };

/** The invisible body that takes a press on a shape. */
export function HitArea({ shape, unit, onDown }: { shape: Shape; unit: number; onDown: (e: ReactPointerEvent) => void }) {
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
export function Outline({ shape, unit }: { shape: Shape; unit: number }) {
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
/** The box a selection is drawn around: a text's box grown by TEXT_GAP_PX on every side, any other box as it is. */
export function framed(shape: Shape, unit: number): Shape["box"] {
  if (!shape.text) return shape.box;
  const [x, y, w, h] = shape.box;
  const gap = TEXT_GAP_PX * unit;
  return [x - gap, y - gap, w + 2 * gap, Math.max(0, h) + 2 * gap];
}

function handleAt(handle: Handle, [x, y, w, h]: Shape["box"]): Pt {
  const hx = handle.includes("w") ? x : handle.includes("e") ? x + w : x + w / 2;
  const hy = handle.includes("n") ? y : handle.includes("s") ? y + h : y + h / 2;
  return [hx, hy];
}

/** The selected shape's frame and handles: eight on a box, one at each end of an arrow or line. */
export function Selection({ shape, unit, onHandle, onEnd }: { shape: Shape; unit: number; onHandle: (e: ReactPointerEvent, h: Handle) => void; onEnd: (e: ReactPointerEvent, end: End) => void }) {
  const box = framed(shape, unit);
  const [x, y, w, h] = box;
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
      {HANDLES.map((handle) => <Grip key={handle} at={handleAt(handle, box)} unit={unit} name={handle} cursor={CURSORS[handle]} onDown={(e) => onHandle(e, handle)} />)}
    </g>
  );
}

/**
 * The edge band of a text box: a strip about EDGE_PX wide straddling its
 * frame, which lies TEXT_GAP_PX outside the box, so a press on the text
 * (even its first or last character, flush with the box) is always the
 * text's, for typing and selecting; the band moves the box.
 */
export function EdgeBand({ shape, unit, onDown, onDouble }: { shape: Shape; unit: number; onDown: (e: ReactPointerEvent) => void; onDouble?: () => void }) {
  const [x, y, w, h] = framed(shape, unit);
  const band = EDGE_PX * unit;
  return <rect data-shape-hit={shape.name} data-edge="" x={x} y={y} width={w} height={h} fill="none" stroke="transparent" strokeWidth={band} pointerEvents="stroke" style={{ cursor: "move" }} onPointerDown={onDown} onDoubleClick={onDouble} />;
}

/** The guides a drag snapped to: thin lines across the canvas. */
export function Guides({ guides, canvas, unit }: { guides: Guide[]; canvas: { w: number; h: number }; unit: number }) {
  return (
    <g data-guides={guides.length} pointerEvents="none">
      {guides.map((g, i) => (g.axis === "x" ? <line key={i} data-guide="x" x1={g.at} x2={g.at} y1={0} y2={canvas.h} stroke={GUIDE_INK} strokeWidth={unit} /> : <line key={i} data-guide="y" x1={0} x2={canvas.w} y1={g.at} y2={g.at} stroke={GUIDE_INK} strokeWidth={unit} />))}
    </g>
  );
}

/** The frame of a selected element that does not move: a template slot, a figure, a table. */
export function ElementFrame({ name, box, unit }: { name: string; box: Shape["box"]; unit: number }) {
  const [x, y, w, h] = box;
  return (
    <g data-element-selected={name} pointerEvents="none">
      <rect x={x} y={y} width={w} height={Math.max(0, h)} fill="none" stroke={HALO} strokeWidth={3 * unit} />
      <rect x={x} y={y} width={w} height={Math.max(0, h)} fill="none" stroke={FRAME_INK} strokeWidth={unit} />
    </g>
  );
}
