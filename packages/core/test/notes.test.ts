import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPack, makeSlideSpec, speakerNotes, type Pack } from "../src/index.js";

const packJson = JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8"));
const loaded = loadPack(packJson);
if (!loaded.ok) throw new Error(loaded.problems.join("; "));
const pack: Pack = loaded.pack;

describe("speakerNotes", () => {
  it("reads the note-role slot as plain text, markup stripped", () => {
    expect(speakerNotes(pack, makeSlideSpec("note-figure", { note: "Hello **world**" }))).toEqual(["Hello world"]);
  });

  it("returns nothing when a slide has no filled note", () => {
    expect(speakerNotes(pack, makeSlideSpec("note-figure", { title: "T" }))).toEqual([]);
    expect(speakerNotes(pack, null)).toEqual([]);
  });

  it("reads multiple note slots in declaration order with markup stripped", () => {
    const spec = makeSlideSpec("note-figure", {
      overrides: { slots: { "note:b": { role: "note", box: [40, 40, 880, 460] } } },
      note: "first note",
      "note:b": "**tail** note",
    });
    expect(speakerNotes(pack, spec)).toEqual(["first note", "tail note"]);
  });
});
