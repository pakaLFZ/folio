import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FolioApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { savePastedImage } from "../src/figurepaste.js";
import { slotTrace } from "../src/hooks/slottrace.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1f5d4b50000000049454e44ae426082", "hex");

/** A workspace whose one layout has a figure slot fig:a. */
function workspaceDir(): { root: string; deck: string } {
  const root = mkdtempSync(join(tmpdir(), "folio-figurepaste-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  mkdirSync(join(root, "templates/p"), { recursive: true });
  const slots = { title: { role: "body", box: [0, 0, 400, 40] }, "fig:a": { role: "figure", box: [0, 50, 300, 200] } };
  writeFileSync(join(root, "templates/p/pack.json"), JSON.stringify({ name: "p", version: 1, canvas: { w: 400, h: 300, unit: "pt" }, roles: { body: { size: 10, lineHeight: 1.2 } }, tables: {}, backgrounds: { plain: { fill: "#fff", ink: "#000" } }, layouts: { f: { background: "plain", description: "", slots } } }));
  const deck = join(root, "decks/d");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "fedcba9876543210", title: "d", template: "p@1", order: ["s001"] }));
  return { root, deck };
}

const writeSlide = (deck: string, figure: string) => writeFileSync(join(deck, "slides/s001.json"), JSON.stringify({ root: "s", elements: { s: { type: "f", props: { title: "t", "fig:a": figure }, children: [] } } }));

describe("a pasted image", () => {
  it("is saved under fig/ with a pasted trace, and raises no figure warning", () => {
    const { root, deck } = workspaceDir();
    writeSlide(deck, "fig/none.png");
    const app = new FolioApp(loadConfig(root));
    const store = [...app.workspace.decks.values()][0]!;
    const { path, record } = savePastedImage(store, PNG, "image.png", "user");
    expect(path).toMatch(/^fig\/pasted-\d{8}-\d{6}-[0-9a-f]{4}\.png$/);
    expect(readFileSync(join(deck, path)).equals(PNG)).toBe(true);
    expect(JSON.parse(readFileSync(join(deck, `${path}.trace.json`), "utf8"))).toEqual(record);
    expect(record).toMatchObject({ kind: "pasted", name: "image.png", type: "image/png", by: "user", output: { bytes: PNG.length } });
    writeSlide(deck, path);
    const figureCodes = () => app.warnings.slideWarnings(store, "s001", null).filter((w) => w.code.startsWith("FOLIO-FIG") && w.state !== "absent").map((w) => w.code);
    expect(figureCodes()).toEqual([]);
    const traced = slotTrace(store, "s001", "fig:a");
    expect(traced.state).toBe("file");
    expect(traced.command).toBeNull();
    expect(traced.file).toMatchObject({ path, matches: true, problem: null, pasted: { by: "user", name: "image.png" } });
    writeFileSync(join(deck, path), Buffer.concat([PNG, Buffer.from([0])]));
    expect(figureCodes()).toEqual(["FOLIO-FIG-004"]);
  });

  it("is refused when it is not an image, and nothing is written", () => {
    const { root, deck } = workspaceDir();
    writeSlide(deck, "");
    const app = new FolioApp(loadConfig(root));
    const store = [...app.workspace.decks.values()][0]!;
    expect(() => savePastedImage(store, Buffer.from("%PDF-1.7"), "x.png", "user")).toThrow(/only PNG, JPEG, GIF, WebP and SVG/);
    expect(existsSync(join(deck, "fig"))).toBe(false);
  });

  it("never lands on another pasted file", () => {
    const { root } = workspaceDir();
    const app = new FolioApp(loadConfig(root));
    const store = [...app.workspace.decks.values()][0]!;
    const paths = new Set<string>();
    for (let i = 0; i < 20; i += 1) paths.add(savePastedImage(store, PNG, "image.png", "user").path);
    expect(paths.size).toBe(20);
  });
});
