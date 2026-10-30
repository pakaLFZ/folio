import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { makeSlideSpec } from "@folio/core";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const plain = fileURLToPath(new URL("../../../packages/server/packs/plain", import.meta.url));
const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));

function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

function deckOf(root: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(root, "decks/talk/deck.json"), "utf8"));
}

/** A nus-icl workspace with one note-figure slide. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-pn-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee01", title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "One", note: "Some text." })));
  return root;
}

describe("folio deck page-numbers", { timeout: 60_000 }, () => {
  it("turns page numbers on, moved, and off again", () => {
    const root = workspace();
    const on = folio(root, ["deck", "page-numbers", "decks/talk", "on"]);
    expect(on.status, on.stderr).toBe(0);
    expect(on.stdout).toContain("page numbers on");
    expect(deckOf(root).pageNumbers).toBe(true);

    const moved = folio(root, ["deck", "page-numbers", "decks/talk", "on", "--position", "bottom-left"]);
    expect(moved.status, moved.stderr).toBe(0);
    expect(deckOf(root).pageNumbers).toEqual({ position: "bottom-left" });

    const off = folio(root, ["deck", "page-numbers", "decks/talk", "off"]);
    expect(off.status, off.stderr).toBe(0);
    expect(deckOf(root).pageNumbers).toBeUndefined();
  });

  it("refuses a bad position naming the field", () => {
    const root = workspace();
    const run = folio(root, ["deck", "page-numbers", "decks/talk", "on", "--position", "side"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("--position side");
    expect(run.stderr).toContain("is not a position");
  });

  it("refuses on for a pack that declares no pageNumbers", () => {
    const root = mkdtempSync(join(tmpdir(), "folio-pn-plain-"));
    roots.push(root);
    cpSync(plain, join(root, "templates/plain"), { recursive: true });
    // Remove the pack's pageNumbers so it cannot number.
    const packPath = join(root, "templates/plain/pack.json");
    const packJson = JSON.parse(readFileSync(packPath, "utf8"));
    delete packJson.pageNumbers;
    writeFileSync(packPath, JSON.stringify(packJson));
    writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
    const deck = join(root, "decks/talk");
    mkdirSync(join(deck, "slides"), { recursive: true });
    writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee02", title: "Talk", template: "plain@1", order: ["s001"] }));
    writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("title", { title: "One" })));
    const run = folio(root, ["deck", "page-numbers", "decks/talk", "on"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("declares no pageNumbers");
  });
});
