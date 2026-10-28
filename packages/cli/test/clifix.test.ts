import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { COMMANDS, USAGES, usageFor } from "../src/commands.js";

const BIN = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));

/** Run the real CLI, isolated to one cwd, so cold start is the only wait. */
function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

describe("folio <command> --help", () => {
  it("has a usage string for every command", () => {
    for (const name of Object.keys(COMMANDS)) {
      expect(USAGES[name], name).toBeTruthy();
      expect(usageFor(name), name).toContain("usage:");
    }
  });

  it("prints that command's usage and exits 0, for --help and -h", () => {
    const cwd = mkdtempSync(join(tmpdir(), "folio-help-"));
    roots.push(cwd);
    for (const name of ["new", "prompt", "hook", "slide", "init-deck", "pack"]) {
      const run = folio(cwd, [name, "--help"]);
      expect(run.status, `${name} stderr: ${run.stderr}`).toBe(0);
      expect(run.stdout).toContain(USAGES[name]!.split("\n")[0]);
    }
    const short = folio(cwd, ["layouts", "-h"]);
    expect(short.status, short.stderr).toBe(0);
    expect(short.stdout).toContain("folio layouts");
  }, 60_000);

  it("still exits 2 on a wrong invocation", () => {
    const cwd = mkdtempSync(join(tmpdir(), "folio-help-"));
    roots.push(cwd);
    const run = folio(cwd, ["new"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("usage: folio new");
  }, 60_000);
});

describe("folio init-deck writes folio.toml", () => {
  it("writes the minimal folio.toml in a fresh folder so the next command works", () => {
    const root = mkdtempSync(join(tmpdir(), "folio-init-"));
    roots.push(root);
    const run = folio(root, ["init-deck", "decks/talk", "--title", "CO2 in the pore"]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("wrote");
    expect(existsSync(join(root, "folio.toml"))).toBe(true);
    expect(readFileSync(join(root, "folio.toml"), "utf8")).toContain('decks = "decks"');
    // The next command finds the deck under decks/, not the deck folder itself.
    const layouts = folio(root, ["layouts", "decks/talk"]);
    expect(layouts.status, layouts.stderr).toBe(0);
    expect(layouts.stdout).toContain("plain@1");
  }, 60_000);

  it("reuses an existing folio.toml without rewriting it", () => {
    const root = mkdtempSync(join(tmpdir(), "folio-init-"));
    roots.push(root);
    const existing = '[workspace]\ndecks = "decks"\ntemplates = "templates"\n';
    writeFileSync(join(root, "folio.toml"), existing);
    const run = folio(root, ["init-deck", "decks/other", "--title", "Other"]);
    expect(run.status, run.stderr).toBe(0);
    expect(readFileSync(join(root, "folio.toml"), "utf8")).toBe(existing);
  }, 60_000);
});
