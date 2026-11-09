import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { deckToken, makeSlideSpec } from "@folio/core";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));
const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const DECK_ID = "c0ffee00c0ffee00";

/** Run the real CLI, isolated to one cwd. */
function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A workspace with one deck holding two answered comments and one carried from another deck. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-resolve-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  mkdirSync(join(deck, "comments"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: DECK_ID, title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "First" })));
  const at = "2026-11-10T00:00:00.000Z";
  const comments = [
    ["cma", deckToken(DECK_ID)],
    ["cmb", deckToken(DECK_ID)],
    ["cmc", "0badc0de"],
  ];
  for (const [id, deckOf] of comments) {
    writeFileSync(join(deck, "comments", `${id}.json`), JSON.stringify({
      id, deck: deckOf, slide: "s001", slideRev: "r", region: [0, 0, 960, 540], marks: [], components: [], shots: null,
      thread: [{ author: "user", at, text: "fix", slideRev: "r" }], status: "answered", assignee: null, followers: ["user"], createdAt: at, updatedAt: at,
    }));
  }
  return root;
}

const archivedIds = (root: string) => readdirSync(join(root, "decks/talk/comments/.archive")).flatMap((day) => readdirSync(join(root, "decks/talk/comments/.archive", day)).filter((f) => f.endsWith(".json")));

describe("folio comment resolve", () => {
  it("is refused without --user-asked, naming the flag", () => {
    const root = workspace();
    const run = folio(root, ["comment", "resolve", "cma"]);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("--user-asked");
    expect(existsSync(join(root, "decks/talk/comments/cma.json"))).toBe(true);
  }, 60_000);

  it("resolves named comments as the user, archiving them", () => {
    const root = workspace();
    const run = folio(root, ["comment", "resolve", "cma", "--user-asked"]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("cma resolved");
    expect(archivedIds(root)).toEqual(["cma.json"]);
  }, 60_000);

  it("resolves every comment of a deck with --deck, leaving carried files alone", () => {
    const root = workspace();
    const run = folio(root, ["comment", "resolve", "--deck", "decks/talk", "--user-asked"]);
    expect(run.status, run.stderr).toBe(0);
    expect(archivedIds(root).sort()).toEqual(["cma.json", "cmb.json"]);
    expect(JSON.parse(readFileSync(join(root, "decks/talk/comments/cmc.json"), "utf8")).status).toBe("answered");
    const listed = folio(root, ["comments", "decks/talk"]);
    expect(listed.stdout).toContain("no open comments");
    expect(listed.stdout).toContain("skipped 1 comment files that name deck 0badc0de");
  }, 60_000);
});

describe("folio deck import into a workspace that has the deck", () => {
  it("re-points the imported comments to the fresh id", () => {
    const root = workspace();
    const zip = join(root, "talk.folio.zip");
    const exported = folio(root, ["deck", "export", "decks/talk", "--out", zip, "--with-comments", "--without-cache"]);
    expect(exported.status, exported.stderr).toBe(0);
    const imported = folio(root, ["deck", "import", zip, "--name", "talk-again"]);
    expect(imported.status, imported.stderr).toBe(0);
    const fresh = JSON.parse(readFileSync(join(root, "decks/talk-again/deck.json"), "utf8")).id as string;
    expect(fresh).not.toBe(DECK_ID);
    const deckOf = (id: string) => JSON.parse(readFileSync(join(root, "decks/talk-again/comments", `${id}.json`), "utf8")).deck;
    expect([deckOf("cma"), deckOf("cmb"), deckOf("cmc")]).toEqual([deckToken(fresh), deckToken(fresh), "0badc0de"]);
  }, 120_000);
});
