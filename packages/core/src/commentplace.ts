/**
 * Where on its slide a comment is, in words an agent can act on: the box or
 * the point in pt on the canvas, the part of the slide, the slots under it,
 * and the slots around it, so a comment on blank space is placed as exactly
 * as one on a text (spec/comments/region-comments.md, "Where it is").
 */
import { boxesIntersect, type FolioComment } from "./comments.js";
import type { Box } from "./pack.js";

type Placed = Pick<FolioComment, "region" | "marks" | "components"> & { point?: [number, number] };
interface Canvas { w: number; h: number }
/** A slot's box on the slide, and whether it holds nothing. */
export interface PlacedSlot { box: Box; empty?: boolean }

const NEAREST = 3;
/** A slot further away than this many pt says nothing about a place. */
const NEAR_PT = 240;

const n = (value: number): number => Math.round(value);
const span = ([x, y, w, h]: Box): string => `x ${n(x)} to ${n(x + w)}, y ${n(y)} to ${n(y + h)}`;

/** Whether a region is the canvas itself: nothing was pointed at with it. */
const isWhole = ([x, y, w, h]: Box, canvas: Canvas): boolean => x <= 0 && y <= 0 && x + w >= canvas.w && y + h >= canvas.h;

/** What was pointed at: the region, else the point as a box of no size, else null for the whole slide. */
export function pointedAt(c: Pick<Placed, "region" | "point">, canvas: Canvas): Box | null {
  if (!isWhole(c.region, canvas)) return c.region;
  return c.point ? [c.point[0], c.point[1], 0, 0] : null;
}

/** The ninth of the slide a box's middle is in, e.g. `upper right`. */
function partOf([x, y, w, h]: Box, canvas: Canvas): string {
  const third = (at: number, of: number, names: [string, string, string]) => names[Math.max(0, Math.min(2, Math.floor((at / of) * 3)))]!;
  const down = third(y + h / 2, canvas.h, ["upper", "middle", "lower"]);
  const across = third(x + w / 2, canvas.w, ["left", "centre", "right"]);
  return down === "middle" && across === "centre" ? "centre" : `${down} ${across}`;
}

/** Where a slot lies from a box, and how far: the wider of the two gaps between them. */
function gapTo([x, y, w, h]: Box, [sx, sy, sw, sh]: Box): { gap: number; side: string } {
  const across = Math.max(sx - (x + w), x - (sx + sw));
  const down = Math.max(sy - (y + h), y - (sy + sh));
  if (down >= across) return { gap: down, side: sy > y ? "below" : "above" };
  return { gap: across, side: sx > x ? "right of" : "left of" };
}

const touches = (box: Box, slot: Box): boolean => boxesIntersect([box[0], box[1], Math.max(box[2], 0.01), Math.max(box[3], 0.01)], slot);

/**
 * A comment's place in a line.
 *
 * @param slots - the slide's slots as they are now; without them the slots under and around the place are left out.
 * @returns e.g. `box x 600 to 780, y 40 to 120 pt on a 960 x 540 slide, upper right; on blank space; nearest: title 12 pt above it`.
 */
export function placeText(c: Placed, canvas: Canvas, slots?: Record<string, PlacedSlot>): string {
  const at = pointedAt(c, canvas);
  if (!at) return `the whole slide (${n(canvas.w)} x ${n(canvas.h)} pt)`;
  const what = at[2] || at[3] ? `box ${span(at)}` : `point x ${n(at[0])}, y ${n(at[1])}`;
  const parts = [`${what} pt on a ${n(canvas.w)} x ${n(canvas.h)} slide, ${partOf(at, canvas)}`];
  // Chosen by pointing into a slot, whose box may be mostly empty: the point says where in it.
  if (c.point && (at[2] || at[3])) parts.push(`pointed at x ${n(c.point[0])}, y ${n(c.point[1])}`);
  if (!slots) return parts.join("; ");
  const all = Object.entries(slots);
  const under = all.filter(([, s]) => touches(at, s.box));
  parts.push(under.length ? `over ${under.map(([name, s]) => `${name} (${s.empty ? "empty, " : ""}${span(s.box)})`).join(", ")}` : "on blank space");
  const near = all.filter(([, s]) => !touches(at, s.box)).map(([name, s]) => ({ name, ...gapTo(at, s.box) })).filter((s) => s.gap <= NEAR_PT).sort((a, b) => a.gap - b.gap).slice(0, NEAREST);
  if (!under.length && near.length) parts.push(`nearest: ${near.map((s) => `${s.name} ${n(s.gap)} pt ${s.side} it`).join(", ")}`);
  return parts.join("; ");
}

/** The slots a comment is about, in a few words for a list: their names, where on blank space it is, or the whole slide. */
export function coverText(c: Placed, canvas: Canvas = { w: 960, h: 540 }): string {
  if (c.components.length) return c.components.map((k) => k.slot).join(", ");
  const at = pointedAt(c, canvas);
  return at ? `blank space, ${partOf(at, canvas)}, ${at[2] || at[3] ? span(at) : `x ${n(at[0])}, y ${n(at[1])}`} pt` : "whole slide";
}
