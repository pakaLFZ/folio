/**
 * Comment marks in canvas units (pt): the region outline, pen strokes,
 * rectangles and arrows. Drawn in ink over the slide, the same in the live
 * editor and in the screenshots, and never part of the slide itself.
 */
import type { Box, Mark } from "@folio/core";

export const MARK_INK = "#0b0b0b";

/**
 * A dashed rectangle that auto-contrasts with the background: a solid white
 * stroke a touch wider with no dash, under the ink dash on top. The dark
 * dashes read on a light background; the white between and around them reads
 * on a dark one. Used for the region border, live and while dragging.
 *
 * @param props.box - [x, y, w, h] in canvas units.
 */
export function DashedRect({ box: [x, y, w, h], fill = "none" }: { box: [number, number, number, number]; fill?: string }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke="#ffffff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={MARK_INK} strokeWidth={1.25} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
    </>
  );
}

/**
 * The SVG of one mark.
 *
 * @param mark - the mark.
 * @param weight - stroke width in pt.
 * @returns an SVG element, or null for a mark without enough points.
 */
export function MarkShape({ mark, weight = 2 }: { mark: Mark; weight?: number }) {
  const pts = mark.points;
  const common = { fill: "none", stroke: MARK_INK, strokeWidth: weight, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, vectorEffect: "non-scaling-stroke" as const };
  if (mark.tool === "pen") return pts.length > 1 ? <polyline points={pts.map((p) => p.join(",")).join(" ")} {...common} /> : null;
  if (pts.length < 2) return null;
  const [[x1, y1], [x2, y2]] = [pts[0]!, pts[pts.length - 1]!];
  if (mark.tool === "rect") return <rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} {...common} />;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 12;
  const wing = (a: number) => `${x2 - head * Math.cos(angle - a)},${y2 - head * Math.sin(angle - a)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} {...common} />
      <polyline points={`${wing(0.45)} ${x2},${y2} ${wing(-0.45)}`} {...common} />
    </g>
  );
}

/**
 * A comment's region and marks over a slide.
 *
 * @param props.canvas - the pack canvas size, for the viewBox.
 * @param props.region - the region box, or null.
 * @param props.marks - the sketch.
 * @param props.dim - draw faintly (another comment than the one in focus).
 */
export function MarksLayer({ canvas, region, marks, dim = false, children }: { canvas: { w: number; h: number }; region: Box | null; marks: Mark[]; dim?: boolean; children?: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${canvas.w} ${canvas.h}`} width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible", opacity: dim ? 0.35 : 1, pointerEvents: "none" }}>
      {region ? <DashedRect box={region} fill="rgb(0 0 0 / 0.04)" /> : null}
      {marks.map((m, i) => <MarkShape key={i} mark={m} />)}
      {children}
    </svg>
  );
}

/**
 * Where a comment's region is, in the whole-slide screenshot: four short, faint
 * ink corner ticks just outside the region, never the dashed selection border.
 * The server hides them (`.folio-shot-locator`) before the region shot.
 *
 * @param props.canvas - the pack canvas size, for the viewBox.
 * @param props.region - the region box.
 */
export function RegionCorners({ canvas, region }: { canvas: { w: number; h: number }; region: Box }) {
  const [x, y, w, h] = region;
  const gap = 3;
  const arm = Math.min(10, w / 3, h / 3);
  const corners: [number, number, number, number][] = [[x - gap, y - gap, 1, 1], [x + w + gap, y - gap, -1, 1], [x - gap, y + h + gap, 1, -1], [x + w + gap, y + h + gap, -1, -1]];
  return (
    <svg className="folio-shot-locator" viewBox={`0 0 ${canvas.w} ${canvas.h}`} width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}>
      {corners.map(([cx, cy, dx, dy], i) => (
        <polyline key={i} points={`${cx},${cy + dy * arm} ${cx},${cy} ${cx + dx * arm},${cy}`} fill="none" stroke={MARK_INK} strokeOpacity={0.55} strokeWidth={1.25} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
