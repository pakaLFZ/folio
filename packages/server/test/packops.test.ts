import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { DeckStore } from "../src/deckstore.js";
import { layoutAdd, layoutRemove, layoutRename, setValue } from "../src/layoutedits.js";
import { planMerge } from "../src/packmerge.js";
import { applyPackChange, editJsonText, openPack, packDirOf, writePack } from "../src/packedit.js";
import { fileURLToPath } from "node:url";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));

/** A workspace with a copy of nus-icl, a small pack "other" and one deck on nus-icl@2 using note-figure. */
async function workspace() {
  const root = mkdtempSync(join(tmpdir(), "folio-packops-"));
  roots.push(root);
  const templates = join(root, "templates");
  cpSync(nusIcl, join(templates, "nus-icl"), { recursive: true });
  const other = join(templates, "other");
  mkdirSync(join(other, "images"), { recursive: true });
  mkdirSync(join(other, "hooks", "dots"), { recursive: true });
  writeFileSync(join(other, "images", "nus-mark-black.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  writeFileSync(join(other, "hooks", "dots", "hook.json"), JSON.stringify({ name: "dots", version: 1, command: ["dots.py"], runtime: "python", inputs: { type: "object" } }));
  writeFileSync(join(other, "hooks", "dots", "dots.py"), "print('dots')\n");
  const box = [25.7, 19.8, 908.7, 29.8];
  writeFileSync(join(other, "pack.json"), JSON.stringify({
    name: "other", version: 1, canvas: { w: 960, h: 540, unit: "pt" },
    roles: { title: { size: 30, lineHeight: 1.2, weight: 700 } },
    backgrounds: { plain: { fill: "#FFFFFF", ink: "#000000" }, navy: { fill: "#000080", ink: "#FFFFFF" } },
    layouts: { dots: { description: "Dots.", background: "navy", slots: { title: { role: "title", box }, "fig:a": { role: "figure", box: [25.7, 100, 900, 400], hook: "dots" } }, decorations: [{ image: "images/nus-mark-black.svg", box: [849.3, 15, 84.6, 38.3] }] } },
  }, null, 2));
  const deck = DeckStore.create(join(root, "decks", "talk"), "Talk", "nus-icl@2");
  await deck.newSlide("note-figure", { title: "A", note: "Some text", "set-id": "ID 1234abcd" }, "test");
  return { root, templates, deck, nus: () => openPack(join(templates, "nus-icl")), other: () => openPack(other) };
}

const text = (dir: string) => readFileSync(join(dir, "pack.json"), "utf8");

describe("folio pack merge", () => {
  it("refuses names both packs define differently, naming the --rename that resolves each", async () => {
    const w = await workspace();
    expect(() => planMerge(w.other(), w.nus(), { rename: {} })).toThrow(/roles\.title: both packs define it differently \(.*\); merge it under another name with --rename roles\.title=<new>/);
  });

  it("copies layouts, styles, backgrounds, hooks and images, keeping the version and the file's LF line endings", async () => {
    const w = await workspace();
    const before = text(join(w.templates, "nus-icl"));
    const lines = applyPackChange(w.nus(), planMerge(w.other(), w.nus(), { rename: { "roles.title": "other-title" } }), [w.deck]);
    const after = text(join(w.templates, "nus-icl"));
    const json = JSON.parse(after);
    expect(lines.join("\n")).toMatch(/copied layout dots[\s\S]*version 2 kept/);
    expect(json.version).toBe(2);
    expect(json.roles["other-title"]).toMatchObject({ size: 30 });
    expect(json.backgrounds.navy).toEqual({ fill: "#000080", ink: "#FFFFFF" });
    expect(json.layouts.dots.slots.title.style).toBe("other-title");
    expect(json.layouts.dots.decorations[0].image).toBe("images/other-nus-mark-black.svg");
    expect(existsSync(join(w.templates, "nus-icl", "images", "other-nus-mark-black.svg"))).toBe(true);
    expect(existsSync(join(w.templates, "nus-icl", "hooks", "dots", "dots.py"))).toBe(true);
    expect(after.includes("\r")).toBe(false);
    expect(after.startsWith(before.slice(0, before.indexOf('"roles"')))).toBe(true);
    expect((after.match(/720\.0/g) ?? []).length).toBe((before.match(/720\.0/g) ?? []).length);
  });

  it("shares what is the same, and merges only the layouts named", async () => {
    const w = await workspace();
    const self = openPack(join(w.templates, "nus-icl"));
    const change = planMerge(self, w.nus(), { layouts: ["note-figure"], rename: { "note-figure": "note-figure-copy" } });
    expect(change.lines).toContain("shared backgrounds.plain (the same in both)");
    expect(change.edits.map((e) => e.path.join("."))).toEqual(["layouts.note-figure-copy"]);
  });

  it("refuses another canvas size and an unknown layout", async () => {
    const w = await workspace();
    const other = w.other();
    other.pack!.canvas.w = 720;
    expect(() => planMerge(other, w.nus(), { rename: {} })).toThrow(/720 x 540 pt.*960 x 540 pt/);
    expect(() => planMerge(w.other(), w.nus(), { layouts: ["nope"], rename: {} })).toThrow(/has no layout nope \(layouts: dots\)/);
  });
});

describe("folio pack edit", () => {
  it("adds a copy of a layout and renames it in place, keeping its position", async () => {
    const w = await workspace();
    applyPackChange(w.nus(), layoutAdd(w.nus(), "spare", { layout: "blank" }), [w.deck]);
    const lines = applyPackChange(w.nus(), layoutRename(w.nus(), "spare", "spare-2"), [w.deck]);
    const keys = Object.keys(JSON.parse(text(join(w.templates, "nus-icl"))).layouts);
    expect(keys.at(-1)).toBe("spare-2");
    expect(lines.join("\n")).toContain("version 2 -> 3: removed layout:spare");
    expect(JSON.parse(readFileSync(join(w.deck.dir, "deck.json"), "utf8")).template).toBe("nus-icl@3");
  });

  it("refuses to remove or rename a layout a deck uses, naming the slide", async () => {
    const w = await workspace();
    expect(() => applyPackChange(w.nus(), layoutRemove(w.nus(), "note-figure"), [w.deck])).toThrow(/talk\/s001: Layout note-figure is not in pack nus-icl/);
    expect(() => applyPackChange(w.nus(), layoutRename(w.nus(), "note-figure", "nf"), [w.deck])).toThrow(/would stop rendering/);
    expect(JSON.parse(text(join(w.templates, "nus-icl"))).version).toBe(2);
  });

  it("archives a removed layout, bumps the version and re-pins the deck", async () => {
    const w = await workspace();
    const deckJson = join(w.deck.dir, "deck.json");
    const before = new Date("2026-01-01T00:00:00Z");
    utimesSync(deckJson, before, before);
    const lines = applyPackChange(w.nus(), layoutRemove(w.nus(), "blank"), [w.deck]);
    expect(lines).toContain(`re-pinned ${w.deck.dir} to nus-icl@3`);
    expect(JSON.parse(readFileSync(deckJson, "utf8")).template).toBe("nus-icl@3");
    expect(statSync(deckJson).mtime.toISOString()).toBe(before.toISOString());
    const archived = join(w.templates, "nus-icl", ".archive");
    const day = readdirSync(archived)[0]!;
    expect(JSON.parse(readFileSync(join(archived, day, "layouts", "blank.json"), "utf8")).description).toBe("An empty page.");
    expect(JSON.parse(text(join(w.templates, "nus-icl"))).layouts.blank).toBeUndefined();
  });

  it("sets one value in place and refuses a field pack.json does not have", async () => {
    const w = await workspace();
    const before = text(join(w.templates, "nus-icl"));
    applyPackChange(w.nus(), setValue(w.nus(), "layouts.title.slots.title.box.1=300"), [w.deck]);
    const after = text(join(w.templates, "nus-icl"));
    expect(JSON.parse(after).layouts.title.slots.title.box).toEqual([22.5, 300, 720, 212.4]);
    expect(after.length - before.length).toBe(-2);
    expect(() => setValue(w.nus(), "layouts.title.slots.title.boxx=[1,2,3,4]")).toThrow(/no such field/);
    expect(() => setValue(w.nus(), "roles.note.size=big")).toThrow(/not JSON/);
    expect(() => applyPackChange(w.nus(), setValue(w.nus(), "layouts.title.background=\"navy\""), [w.deck])).toThrow(/not one of the theme's backgrounds/);
  });

  it("refuses a slot role change that empties a filled slot's kind", async () => {
    const w = await workspace();
    expect(() => applyPackChange(w.nus(), setValue(w.nus(), 'layouts.note-figure.slots.set-id.role="figure"'), [w.deck])).toThrow(/set-id of layout note-figure holds content/);
  });

  it("finds packs by name or folder and names the fix when there is none", async () => {
    const w = await workspace();
    expect(packDirOf(w.templates, "nus-icl")).toBe(join(w.templates, "nus-icl"));
    expect(() => packDirOf(w.templates, "missing")).toThrow(/folio pack import <file.pptx> --name missing/);
  });
});

describe("writePack", () => {
  it("takes the pack's lock and plans each change from the file on disk, so two writers both land", async () => {
    const w = await workspace();
    const dir = join(w.templates, "nus-icl");
    await Promise.all(["one", "two"].map((name) => writePack(dir, [w.deck], (handle) => layoutAdd(handle, name, { layout: "blank" }))));
    const json = JSON.parse(text(dir));
    expect([json.layouts.one, json.layouts.two].every(Boolean)).toBe(true);
    expect(json.version).toBe(2);
  });
});

describe("in-place JSON edits", () => {
  it("keep CRLF and the indent when adding, renaming and removing members", () => {
    const crlf = '{\r\n "a": 1.0,\r\n "b": {\r\n  "c": 2\r\n }\r\n}\r\n';
    const out = editJsonText(crlf, [{ op: "set", path: ["b", "d"], value: [1, 2] }, { op: "rename", path: ["b"], to: "e" }, { op: "remove", path: ["e", "c"] }]);
    expect(out).toContain('"a": 1.0');
    expect(out.replace(/\r\n/g, "")).not.toContain("\n");
    expect(JSON.parse(out)).toEqual({ a: 1, e: { d: [1, 2] } });
  });
});
