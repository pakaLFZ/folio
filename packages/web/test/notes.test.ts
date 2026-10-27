import { loadPack, makeSlideSpec, type Pack } from "@folio/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { speakerNotes } from "../src/present/notes";

const loaded = loadPack(JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8")));
if (!loaded.ok) throw new Error("pack");
const pack: Pack = loaded.pack;

describe("speakerNotes", () => {
  it("reads the note-role slot as plain text", () => {
    expect(speakerNotes(pack, makeSlideSpec("note-figure", { note: "Hello **world**" }))).toEqual(["Hello world"]);
  });

  it("returns nothing when a slide has no filled note", () => {
    expect(speakerNotes(pack, makeSlideSpec("note-figure", { title: "T" }))).toEqual([]);
    expect(speakerNotes(pack, null)).toEqual([]);
  });
});
