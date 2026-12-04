/**
 * The arithmetic of dragging a table's column border (spec/slides/tables.md,
 * "Column widths"): widths are fractions of the table's width, the two
 * columns beside the border trade width so the total never changes, and no
 * column gets narrower than its cell padding plus one em of its font.
 */
import type { TableStyle } from "@folio/core";

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** The narrowest a column may be dragged, in pt: its left and right cell padding plus one em of the table's font size. */
export function minColumnPt(style: TableStyle): number {
  return style.cellPad[1] + style.cellPad[3] + style.size;
}

/**
 * The narrowest column as a fraction of the table's width.
 *
 * @param widthPt - the table's width in pt.
 * @param columns - how many columns it has; the minimum never exceeds an even share.
 */
export function minFraction(style: TableStyle, widthPt: number, columns: number): number {
  return Math.min(widthPt > 0 ? minColumnPt(style) / widthPt : 0, 1 / Math.max(1, columns));
}

/**
 * Fractions of the whole from measured widths, four decimals each, the last
 * column taking the rounding so they sum to 1.
 *
 * @param sizes - each column's drawn width, in any one unit.
 */
export function fractionsOf(sizes: number[]): number[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  const out: number[] = [];
  let used = 0;
  for (let i = 0; i < sizes.length - 1; i++) {
    const f = round4(total > 0 ? sizes[i]! / total : 1 / sizes.length);
    out.push(f);
    used += f;
  }
  if (sizes.length) out.push(round4(1 - used));
  return out;
}

/**
 * Move the border right of column `border` by `delta`: the column left of it
 * gains what the column right of it loses, neither below `min` (or half
 * their sum, when the two together are narrower than two minimums).
 *
 * @param widths - the fractions before the drag.
 * @param border - the column left of the border, 0-based.
 * @param delta - how far the border moved, as a fraction of the table's width.
 * @param min - the narrowest column, as a fraction of the table's width.
 * @returns new fractions, four decimals each, with the same sum; others unchanged.
 */
export function tradeWidths(widths: number[], border: number, delta: number, min: number): number[] {
  const left = widths[border];
  const right = widths[border + 1];
  if (left === undefined || right === undefined) return widths;
  const pair = left + right;
  const floor = Math.min(min, pair / 2);
  const nextLeft = round4(Math.min(pair - floor, Math.max(floor, left + delta)));
  const out = widths.slice();
  out[border] = nextLeft;
  out[border + 1] = round4(pair - nextLeft);
  return out;
}
