import { describe, expect, it } from "vitest";
import type { TableStyle } from "@folio/core";
import { fractionsOf, minColumnPt, minFraction, tradeWidths } from "../src/editor/columnWidths";

const style = { size: 14, cellPad: [3.6, 7.2, 3.6, 7.2] } as TableStyle;
const sum = (ws: number[]) => ws.reduce((a, b) => a + b, 0);

describe("column border drag", () => {
  it("lets the two columns beside the border trade width, the others and the total unchanged", () => {
    const out = tradeWidths([0.2, 0.3, 0.5], 1, 0.1, 0.05);
    expect(out).toEqual([0.2, 0.4, 0.4]);
    expect(sum(out)).toBeCloseTo(1, 6);
    expect(tradeWidths([0.2, 0.3, 0.5], 0, -0.05, 0.05)).toEqual([0.15, 0.35, 0.5]);
  });
  it("stops a column at the minimum on either side", () => {
    expect(tradeWidths([0.5, 0.5], 0, 0.9, 0.1)).toEqual([0.9, 0.1]);
    expect(tradeWidths([0.5, 0.5], 0, -0.9, 0.1)).toEqual([0.1, 0.9]);
  });
  it("splits a pair narrower than two minimums evenly at most", () => {
    expect(tradeWidths([0.1, 0.1, 0.8], 0, 0.5, 0.2)).toEqual([0.1, 0.1, 0.8]);
  });
  it("ignores a border past the last column", () => {
    expect(tradeWidths([0.5, 0.5], 1, 0.1, 0)).toEqual([0.5, 0.5]);
  });
  it("rounds to four decimals and keeps the sum at 1", () => {
    const out = tradeWidths([0.3333, 0.3333, 0.3334], 0, 0.123456, 0.01);
    expect(out[0]).toBe(0.4568);
    expect(sum(out)).toBeCloseTo(1, 6);
  });
  it("turns drawn widths into fractions, the last taking the rounding", () => {
    expect(fractionsOf([100, 100, 100])).toEqual([0.3333, 0.3333, 0.3334]);
    expect(fractionsOf([150, 50])).toEqual([0.75, 0.25]);
    expect(sum(fractionsOf([1, 2, 3, 4, 5, 6, 7]))).toBeCloseTo(1, 6);
  });
  it("keeps a column at least its padding plus one em, or an even share when that is smaller", () => {
    expect(minColumnPt(style)).toBeCloseTo(28.4, 6);
    expect(minFraction(style, 284, 2)).toBeCloseTo(0.1, 6);
    expect(minFraction(style, 50, 2)).toBe(0.5);
  });
});
