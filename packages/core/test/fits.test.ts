import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fitProps, layoutFit, loadPack, overText, type Pack } from "../src/index.js";

const AT = "2026-10-28T00:00:00.000Z";
const where = { deck: "d", slide: "s002" };
const json = JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8"));
const loaded = loadPack(json);
if (!loaded.ok) throw new Error(loaded.problems.join("\n"));
const pack: Pack = loaded.pack;
const layout = pack.layouts["note-figure"]!;

describe("overText", () => {
  it("names a line overflow as the lines past the limit", () => {
    expect(overText("FOLIO-OVF-001", { lines: 5, limit: 4 })).toBe("1 line");
    expect(overText("FOLIO-OVF-001", { lines: 7, limit: 4 })).toBe("3 lines");
  });
  it("names widths and heights in pt", () => {
    expect(overText("FOLIO-OVF-002", { overPt: 12.34 })).toBe("12.3 pt");
    expect(overText("FOLIO-OVF-003", { heightPt: 312, maxPt: 300 })).toBe("12 pt");
    expect(overText("FOLIO-OVF-005", { heightPt: -12 })).toBe("-12 pt");
    expect(overText("FOLIO-OVF-006", { heightPt: 212, maxPt: 180 })).toBe("32 pt");
  });
  it("names a wrapped cell as the extra lines beyond one", () => {
    expect(overText("FOLIO-OVF-004", { lines: 3 })).toBe("2 lines");
  });
  it("falls back to the code's own wording for wide code lines", () => {
    expect(overText("FOLIO-OVF-007", { what: "line 3 runs 12.4 pt" })).toBe("line 3 runs 12.4 pt");
  });
});

describe("fitProps", () => {
  it("lays the slide's own overrides aside, keeping its slot content", () => {
    const props = { title: "T", note: "N", overrides: { slots: { title: { box: [0, 0, 10, 10] } } }, background: "plain" };
    expect(fitProps(props)).toEqual({ title: "T", note: "N", background: "plain" });
  });
});

describe("layoutFit", () => {
  it("fits when no slot is over its limit", () => {
    const fit = layoutFit(where, pack, layout, [{ slot: "note", lines: 1, overPt: 0 }], AT);
    expect(fit.fits).toBe(true);
    expect(fit.findings).toEqual([]);
  });
  it("names the overflowing slot and how far over it is", () => {
    const fit = layoutFit(where, pack, layout, [{ slot: "note", lines: 24, overPt: 0 }], AT);
    expect(fit.fits).toBe(false);
    expect(fit.findings.map((f) => [f.slot, f.code, f.over])).toEqual([["note", "FOLIO-OVF-001", `${24 - (Math.floor(400.5 / (14 * 1.26)))} lines`]]);
    expect(fit.findings[0]!.message).toContain("Run folio fits d/s002 to see which layouts fit it.");
  });
  it("reports a non-wrapping slot that runs wide", () => {
    const over = layoutFit(where, pack, layout, [{ slot: "title", lines: 1, overPt: 40 }], AT);
    expect(over.findings.map((f) => [f.slot, f.code, f.over])).toEqual([["title", "FOLIO-OVF-002", "40 pt"]]);
  });
});
