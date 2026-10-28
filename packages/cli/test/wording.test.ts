import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { makeSlideSpec } from "@folio/core";
import { usage } from "../src/commands.js";

const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));
const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));

/** Run the real CLI, isolated to one cwd. */
function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A workspace with one deck, no findings. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-wording-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee00", title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "First" })));
  return root;
}

describe("help and export wording", () => {
  it("calls slide list findings, not warnings", () => {
    expect(usage()).toContain("id, layout, title text and findings");
    expect(usage()).not.toContain("warning count");
  });

  it("deck export reports findings, not warnings", () => {
    const root = workspace();
    const out = join(root, "talk.folio.zip");
    const run = folio(root, ["deck", "export", "decks/talk", "--out", out]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("findings at export time");
    expect(run.stdout).not.toContain("warnings at export time");
  }, 60_000);
});
