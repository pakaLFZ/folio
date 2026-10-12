/**
 * The comment layer over the slide, in canvas units. In comment mode a drag
 * sets the region (a click takes the slot under the pointer) and the pen,
 * rectangle and arrow tools draw marks, and numbered pins mark the slide's
 * open comments; the comment in focus shows its region and marks, or one of its
 * earlier screenshots when a "then" step is chosen.
 */
import { useRef, useState, type PointerEvent, type RefObject } from "react";
import { revisionSteps, type Box, type Layout, type Mark, type Pack } from "@folio/core";
import type { DeckState } from "../editor/deckState";
import { MarkShape, MarksLayer, MARK_INK } from "./marks";
import type { CommentsModel } from "./useComments";

/**
 * Convert a pointer position to canvas units.
 *
 * @returns `[x, y]` in pt on the pack canvas.
 */
function toCanvas(svg: SVGSVGElement, e: PointerEvent): [number, number] {
  const m = svg.getScreenCTM();
  if (!m) return [0, 0];
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
}

/** The box spanned by two points. */
function spanBox(a: [number, number], b: [number, number]): Box {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
}

/**
 * The layer.
 *
 * @param props.model - the comments model.
 * @param props.state - the deck state, for the current slide and mode.
 * @param props.pack - the deck's pack, for the canvas and slot boxes.
 */
export function Sketch({ model, state, pack }: { model: CommentsModel; state: DeckState; pack: Pack }) {
  const svg = useRef<SVGSVGElement>(null);
  const slide = state.current;
  const active = state.mode === "comment";
  const onSlide = model.comments.filter((c) => c.slide === slide && c.status !== "resolved");
  const focused = model.comments.find((c) => c.id === model.focus && c.slide === slide);
  const draft = model.draft?.slide === slide ? model.draft : null;
  const record = slide ? state.slides[slide] : undefined;
  const layout = record?.spec ? pack.layouts[record.spec.elements[record.spec.root]?.type ?? ""] : undefined;
  const { live, setLive, down, move, up } = usePointerSketch(svg, model, active, layout);
  const steps = focused ? revisionSteps(focused) : [];
  const then = focused && model.step >= 0 && model.step < steps.length ? steps[model.step] : null;
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: active ? "auto" : "none", cursor: active ? (model.tool === "region" ? "crosshair" : "cell") : "default" }}>
      {then?.shots ? <img src={model.shotUrl(focused!.id, then.shots.slide)} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /> : null}
      {focused && !then ? <MarksLayer canvas={pack.canvas} region={focused.region} marks={focused.marks} /> : null}
      {draft ? <MarksLayer canvas={pack.canvas} region={draft.region} marks={draft.marks} /> : null}
      <svg ref={svg} viewBox={`0 0 ${pack.canvas.w} ${pack.canvas.h}`} width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setLive(null)}>
        {live && live.tool === "region" && live.points.length > 1 ? <rect {...rectOf(spanBox(live.points[0]!, live.points[live.points.length - 1]!))} fill="rgb(0 0 0 / 0.04)" stroke={MARK_INK} strokeDasharray="5 4" strokeWidth={1.25} vectorEffect="non-scaling-stroke" /> : null}
        {live && live.tool !== "region" ? <MarkShape mark={{ tool: live.tool as Mark["tool"], points: live.points }} /> : null}
        {active ? onSlide.map((c, i) => (
          <g key={c.id} data-pin={c.id} style={{ cursor: "pointer", pointerEvents: "auto", opacity: focused && focused.id !== c.id ? 0.45 : 1 }} onPointerDown={(e) => e.stopPropagation()} onClick={() => model.setFocus(c.id)}>
            <circle cx={c.region[0]} cy={c.region[1]} r={9} fill={MARK_INK} stroke="#fff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            <text x={c.region[0]} y={c.region[1] + 3.6} textAnchor="middle" fontSize={10} fontFamily="ui-monospace, monospace" fill="#fff">{i + 1}</text>
          </g>
        )) : null}
      </svg>
    </div>
  );
}

/**
 * Drawing with the pointer: a drag sets the region (a click takes the slot
 * under it), and the pen, rectangle and arrow tools add marks to the draft.
 *
 * @returns the stroke in progress and the pointer handlers.
 */
function usePointerSketch(svg: RefObject<SVGSVGElement | null>, model: CommentsModel, active: boolean, layout: Layout | undefined) {
  const [live, setLive] = useState<{ tool: string; points: [number, number][] } | null>(null);
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!active || !svg.current || e.button !== 0) return;
    svg.current.setPointerCapture(e.pointerId);
    setLive({ tool: model.tool, points: [toCanvas(svg.current, e)] });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!live || !svg.current) return;
    const p = toCanvas(svg.current, e);
    setLive({ ...live, points: live.tool === "pen" ? [...live.points, p] : [live.points[0]!, p] });
  };
  const up = () => {
    if (!live) return;
    const [a, b] = [live.points[0]!, live.points[live.points.length - 1]!];
    const tiny = Math.hypot(b[0] - a[0], b[1] - a[1]) < 4;
    setLive(null);
    if (live.tool === "region") {
      const hit = tiny && layout ? Object.values(layout.slots).find((s) => a[0] >= s.box[0] && a[0] <= s.box[0] + s.box[2] && a[1] >= s.box[1] && a[1] <= s.box[1] + s.box[3]) : undefined;
      const region = tiny ? (hit ? hit.box : null) : spanBox(a, b);
      if (region) model.editDraft((d) => ({ ...d, region: [...region] as Box }));
    } else if (!tiny || live.tool === "pen") model.editDraft((d) => ({ ...d, marks: [...d.marks, { tool: live.tool as Mark["tool"], points: live.points }] }));
  };
  return { live, setLive, down, move, up };
}

/** SVG rect attributes of a box. */
function rectOf(b: Box) {
  return { x: b[0], y: b[1], width: b[2], height: b[3] };
}
