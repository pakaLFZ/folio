import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { makeSlideSpec } from "@folio/core";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));

function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A nus-icl workspace with two note-figure slides. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-link-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee01", title: "Talk", template: "nus-icl@2", order: ["s001", "s002"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "One", note: "See [the next slide](#s002)." })));
  writeFileSync(join(deck, "slides/s002.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "Two" })));
  return root;
}

describe("folio link", { timeout: 60_000 }, () => {
  it("sets, shows and clears a whole-slot link in one write", () => {
    const root = workspace();
    const set = folio(root, ["link", "decks/talk/s001", "title", "--to", "s002"]);
    expect(set.status, set.stderr).toBe(0);
    expect(set.stdout).toContain("s001 rev");
    expect(set.stdout).toContain("title links to #s002");
    const show = folio(root, ["show", "decks/talk/s001"]);
    expect(show.status, show.stderr).toBe(0);
    expect(show.stdout).toContain('"link": "#s002"');
    const list = folio(root, ["slide", "list", "decks/talk", "--json"]);
    const rows = JSON.parse(list.stdout) as { id: string; links: { slot: string; target: string }[] }[];
    expect(rows[0]!.links).toEqual([{ slot: "title", target: "#s002" }, { slot: "note", target: "#s002" }]);
    const clear = folio(root, ["link", "decks/talk/s001", "title", "--clear"]);
    expect(clear.status, clear.stderr).toBe(0);
    const after = folio(root, ["link", "decks/talk/s001", "title"]);
    expect(after.stdout).toContain("title has no link");
  });

  it("shows inline links in slide list", () => {
    const root = workspace();
    const list = folio(root, ["slide", "list", "decks/talk", "--json"]);
    expect(list.status, list.stderr).toBe(0);
    const rows = JSON.parse(list.stdout) as { id: string; links: { slot: string; target: string }[] }[];
    expect(rows[0]!.links).toEqual([{ slot: "note", target: "#s002" }]);
  });

  it("counts one link whose text carries a subscript once", () => {
    const root = workspace();
    writeFileSync(join(root, "decks/talk/slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "One", note: "See [x_{2}](#s002) and [y](https://e.com)." })));
    const list = folio(root, ["slide", "list", "decks/talk", "--json"]);
    expect(list.status, list.stderr).toBe(0);
    const rows = JSON.parse(list.stdout) as { id: string; links: { slot: string; target: string }[] }[];
    expect(rows[0]!.links).toEqual([{ slot: "note", target: "#s002" }, { slot: "note", target: "https://e.com" }]);
  });

  it("refuses a slot the layout does not have, naming the fix", () => {
    const root = workspace();
    const run = folio(root, ["link", "decks/talk/s001", "nope", "--to", "s002"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('"nope" is not a slot');
    expect(run.stderr).toContain("folio layouts");
  });

  it("refuses a target that is neither a slide id nor a URL", () => {
    const root = workspace();
    const run = folio(root, ["link", "decks/talk/s001", "title", "--to", "not a link"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("not a link target");
  });
});
