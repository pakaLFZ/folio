import { describe, expect, it } from "vitest";
import { imageKindOf, pastedFigurePath } from "../src/imagefile.js";

const bytes = (...parts: (number[] | string)[]) => new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("pasted image kinds", () => {
  it("are read from the bytes", () => {
    expect(imageKindOf(bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toEqual({ ext: "png", type: "image/png" });
    expect(imageKindOf(bytes([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
    expect(imageKindOf(bytes("GIF89a", [1, 2]))?.ext).toBe("gif");
    expect(imageKindOf(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))?.ext).toBe("webp");
    expect(imageKindOf(bytes('<?xml version="1.0"?>\n<!-- drawn -->\n<svg xmlns="http://www.w3.org/2000/svg"/>'))?.ext).toBe("svg");
    expect(imageKindOf(bytes("\uFEFF  <svg width='1'></svg>".replace("\uFEFF", "")))?.ext).toBe("svg");
  });
  it("refuse anything else, whatever its name", () => {
    expect(imageKindOf(bytes("%PDF-1.7"))).toBeNull();
    expect(imageKindOf(bytes("<html><svg></svg></html>"))).toBeNull();
    expect(imageKindOf(bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBeNull();
    expect(imageKindOf(new Uint8Array())).toBeNull();
  });
  it("are saved under fig/ with a UTC stamp and a suffix", () => {
    expect(pastedFigurePath(new Date("2026-11-24T09:05:07.123Z"), "a1b2", { ext: "png", type: "image/png" })).toBe("fig/pasted-20261124-090507-a1b2.png");
  });
});
