import { describe, expect, it } from "vitest";
import { deckPageNumbersProblem, loadPack, pageNumberPlacement, pageNumberText, pageNumbersFor, type Pack } from "../src/index.js";

function packRaw(pageNumbers?: unknown, extraLayouts?: Record<string, unknown>) {
  return {
    name: "pn",
    version: 1,
    canvas: { w: 960, h: 540, unit: "pt" },
    roles: {
      body: { size: 24, lineHeight: 1.3 },
      footnote: { size: 8.5, lineHeight: 1.26, wrap: false },
    },
    backgrounds: { plain: { fill: "#ffffff", ink: "#111111" } },
    layouts: {
      title: { description: "cover", background: "plain", slots: { body: { role: "body", box: [40, 40, 880, 460] } } },
      body: { description: "content", background: "plain", slots: { body: { role: "body", box: [40, 40, 880, 460] } } },
      end: { description: "end", background: "plain", slots: {} },
      ...extraLayouts,
    },
    ...(pageNumbers === undefined ? {} : { pageNumbers }),
  };
}

function load(raw: unknown): Pack {
  const result = loadPack(raw);
  if (!result.ok) throw new Error(result.problems.join("; "));
  return result.pack;
}

describe("page number settings schema", () => {
  it("applies the defaults for inset and format", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(pack.pageNumbers).toEqual({ position: "bottom-right", inset: [24, 14], style: "footnote", format: "{n}" });
  });

  it("refuses a pageNumbers style that is not a role", () => {
    const result = loadPack(packRaw({ position: "bottom-right", style: "nope" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toContain('pageNumbers.style: "nope" is not a role of the pack (roles: body, footnote)');
  });

  it("refuses a skip name that is not a layout", () => {
    const result = loadPack(packRaw({ position: "bottom-right", style: "footnote", skip: ["ghost"] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toContain('pageNumbers.skip: "ghost" is not a layout of this pack (layouts: title, body, end)');
  });

  it("refuses an unknown position naming the field", () => {
    const result = loadPack(packRaw({ position: "middle", style: "footnote" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.some((p) => p.includes('pageNumbers.position'))).toBe(true);
  });
});

describe("pageNumbersFor resolution", () => {
  it("is off by default", () => {
    expect(pageNumbersFor(load(packRaw()), "body", undefined)).toBeNull();
    expect(pageNumbersFor(load(packRaw()), "body", false)).toBeNull();
  });

  it("shows the pack's position and style when on", () => {
    const spec = pageNumbersFor(load(packRaw({ position: "bottom-right", style: "footnote" })), "body", true);
    expect(spec?.position).toBe("bottom-right");
    expect(spec?.style.size).toBe(8.5);
    expect(spec?.style.wrap).toBe(false);
    expect(spec?.inset).toEqual([24, 14]);
    expect(spec?.format).toBe("{n}");
  });

  it("skips a layout named in skip", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote", skip: ["title", "end"] }));
    expect(pageNumbersFor(pack, "title", true)).toBeNull();
    expect(pageNumbersFor(pack, "end", true)).toBeNull();
  });

  it("uses the default skip when the pack names none", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(pageNumbersFor(pack, "title", true)).toBeNull();
    expect(pageNumbersFor(pack, "body", true)).not.toBeNull();
  });

  it("honours a deck position override", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(pageNumbersFor(pack, "body", { position: "top-left" })?.position).toBe("top-left");
  });

  it("honours a layout pageNumber: false over the deck", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }, { body: { description: "content", background: "plain", slots: {}, pageNumber: false } }));
    expect(pageNumbersFor(pack, "body", true)).toBeNull();
  });

  it("honours a layout pageNumber position over the deck's", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }, { body: { description: "content", background: "plain", slots: {}, pageNumber: { position: "bottom-centre" } } }));
    expect(pageNumbersFor(pack, "body", { position: "top-right" })?.position).toBe("bottom-centre");
  });

  it("cannot resolve a style when the pack declares no pageNumbers", () => {
    expect(pageNumbersFor(load(packRaw()), "body", true)).toBeNull();
  });
});

describe("page number text and placement", () => {
  it("fills {n} and {total}", () => {
    const spec = pageNumbersFor(load(packRaw({ position: "bottom-right", style: "footnote", format: "{n} / {total}" })), "body", true)!;
    expect(pageNumberText(spec, 3, 12)).toBe("3 / 12");
    const single = pageNumbersFor(load(packRaw({ position: "bottom-right", style: "footnote" })), "body", true)!;
    expect(pageNumberText(single, 3, 12)).toBe("3");
  });

  it("places bottom-right at the bottom-right inset", () => {
    const spec = pageNumbersFor(load(packRaw({ position: "bottom-right", style: "footnote" })), "body", true)!;
    const placement = pageNumberPlacement({ w: 960, h: 540 }, spec, 3, 12);
    expect(placement.align).toBe("right");
    expect(placement.anchor).toBe("bottom");
    expect(placement.box[0] + placement.box[2]).toBeCloseTo(960 - 24, 0);
    expect(placement.box[1] + placement.box[3]).toBeCloseTo(540 - 14, 0);
  });

  it("places top-left at the top-left inset", () => {
    const spec = pageNumbersFor(load(packRaw({ position: "top-left", style: "footnote" })), "body", true)!;
    const placement = pageNumberPlacement({ w: 960, h: 540 }, spec, 1, 1);
    expect(placement.align).toBe("left");
    expect(placement.anchor).toBe("top");
    expect(placement.box[0]).toBeCloseTo(24, 0);
    expect(placement.box[1]).toBeCloseTo(14, 0);
  });

  it("centres bottom-centre horizontally", () => {
    const spec = pageNumbersFor(load(packRaw({ position: "bottom-centre", style: "footnote" })), "body", true)!;
    const placement = pageNumberPlacement({ w: 960, h: 540 }, spec, 1, 1);
    expect(placement.align).toBe("center");
    expect((placement.box[0] + placement.box[0] + placement.box[2]) / 2).toBeCloseTo(480, 0);
  });
});

describe("deck pageNumbers validation", () => {
  it("accepts true, false and a valid override", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(deckPageNumbersProblem(pack, true)).toBeNull();
    expect(deckPageNumbersProblem(pack, false)).toBeNull();
    expect(deckPageNumbersProblem(pack, { position: "bottom-left" })).toBeNull();
  });

  it("refuses a bad position naming the field", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(deckPageNumbersProblem(pack, { position: "side" })).toContain("pageNumbers.position");
  });

  it("refuses a style that is not a role", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(deckPageNumbersProblem(pack, { style: "ghost" })).toContain('pageNumbers.style: "ghost" is not a role');
  });

  it("refuses a non-object value", () => {
    const pack = load(packRaw({ position: "bottom-right", style: "footnote" }));
    expect(deckPageNumbersProblem(pack, "on")).toContain("pageNumbers: must be true, false, or an object");
  });
});
