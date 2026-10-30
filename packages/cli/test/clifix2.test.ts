import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { makeSlideSpec } from "@folio/core";
import { parseRunHook } from "../src/queuecmds.js";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));

/** Run the real CLI, isolated to one cwd. */
function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A workspace with a nus-icl deck whose figures give one note and one warning. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-clifix2-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  mkdirSync(join(deck, "fig"), { recursive: true });
  writeFileSync(join(deck, "fig/a.png"), "not a real png, but it exists");
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee01", title: "Talk", template: "nus-icl@2", order: ["s001", "s002"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "One", "fig:a": "fig/a.png" })));
  writeFileSync(join(deck, "slides/s002.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "Two", "fig:a": "fig/missing.png" })));
  return root;
}

describe("folio run-hook parses <deck>/<slide> <slot>", () => {
  it("parses the one-argument and two-argument forms to the same parts", () => {
    expect(parseRunHook(["decks/talk/s002/fig:a"])).toEqual({ deck: "decks/talk", slide: "s002", slot: "fig:a" });
    expect(parseRunHook(["decks/talk/s002", "fig:a"])).toEqual({ deck: "decks/talk", slide: "s002", slot: "fig:a" });
  });

  it("names what a wrong form is missing instead of silently mis-parsing", () => {
    expect(() => parseRunHook([])).toThrow(/missing the deck and slide/);
    expect(() => parseRunHook(["decks"])).toThrow(/names no slide or slot/);
    expect(() => parseRunHook(["decks/talk"])).toThrow(/missing the slot/);
    expect(() => parseRunHook(["decks/talk/s002", ""])).toThrow(/slot is empty/);
    expect(() => parseRunHook(["decks/talk/s002", "fig:a", "extra"])).toThrow(/unexpected extra argument extra/);
  });

  it("routes the two-argument form to the whole deck path through the CLI", () => {
    const cwd = mkdtempSync(join(tmpdir(), "folio-runhook-"));
    roots.push(cwd);
    writeFileSync(join(cwd, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
    const two = folio(cwd, ["run-hook", "decks/talk/s002", "fig:a"]);
    expect(two.status, two.stderr).toBe(2);
    expect(two.stderr).toContain("no deck at decks/talk");
    expect(two.stderr).not.toContain("no deck at decks;");
    const one = folio(cwd, ["run-hook", "decks/talk/s002/fig:a"]);
    expect(one.status, one.stderr).toBe(2);
    expect(one.stderr).toContain("no deck at decks/talk");
  }, 60_000);
});

describe("folio slide list counts findings by severity", () => {
  it("says \"1 note\" for a note and \"1 warning\" for a warning, not both as warnings", () => {
    const root = workspace();
    const run = folio(root, ["slide", "list", "decks/talk"]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("s001  note-figure  \"One\"  1 note");
    expect(run.stdout).toContain("s002  note-figure  \"Two\"  1 warning");
    expect(run.stdout).not.toContain("s001  note-figure  \"One\"  1 warning");
  }, 60_000);

  it("reports error, warning and note separately in --json", () => {
    const root = workspace();
    const run = folio(root, ["slide", "list", "decks/talk", "--json"]);
    expect(run.status, run.stderr).toBe(0);
    const rows = JSON.parse(run.stdout) as { id: string; layout: string; title: string; links: { slot: string; target: string }[]; counts: { error: number; warning: number; note: number } }[];
    expect(rows[0]).toEqual({ id: "s001", layout: "note-figure", title: "One", links: [], counts: { error: 0, warning: 0, note: 1 } });
    expect(rows[1]).toEqual({ id: "s002", layout: "note-figure", title: "Two", links: [], counts: { error: 0, warning: 1, note: 0 } });
  }, 60_000);
});
