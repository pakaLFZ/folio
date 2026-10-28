import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));

/** Run the real CLI, isolated to one cwd. */
function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** The smallest pack.json that `folio pack check` accepts. */
const minimalPack = {
  name: "tiny",
  version: 1,
  canvas: { w: 960, h: 540, unit: "pt" },
  roles: { body: { size: 24, lineHeight: 1.3 } },
  backgrounds: { plain: { fill: "#ffffff", ink: "#111111" } },
  layouts: { title: { description: "x", background: "plain", slots: { body: { role: "body", box: [40, 40, 880, 460] } } } },
};

/** A pack folder anywhere on disk, ready to import. */
function packFolder(): string {
  const dir = mkdtempSync(join(tmpdir(), "folio-pack-src-"));
  roots.push(dir);
  writeFileSync(join(dir, "pack.json"), `${JSON.stringify(minimalPack, null, 2)}\n`);
  return dir;
}

describe("folio pack import <dir>", () => {
  it("installs into --into WORKSPACE, not the cwd, writing folio.toml when missing", () => {
    const cwd = mkdtempSync(join(tmpdir(), "folio-pack-cwd-"));
    roots.push(cwd);
    const ws = mkdtempSync(join(tmpdir(), "folio-pack-ws-"));
    roots.push(ws);
    const run = folio(cwd, ["pack", "import", packFolder(), "--into", ws]);
    expect(run.status, run.stderr).toBe(0);
    expect(existsSync(join(ws, "folio.toml"))).toBe(true);
    expect(readFileSync(join(ws, "folio.toml"), "utf8")).toContain('decks = "decks"');
    expect(existsSync(join(ws, "templates", "tiny", "pack.json"))).toBe(true);
    expect(run.stdout).toContain(`workspace ${ws}`);
    // The current directory got nothing.
    expect(existsSync(join(cwd, "templates"))).toBe(false);
    expect(existsSync(join(cwd, "folio.toml"))).toBe(false);
  }, 60_000);

  it("refuses without --into when the cwd is not inside a workspace", () => {
    const cwd = mkdtempSync(join(tmpdir(), "folio-pack-nows-"));
    roots.push(cwd);
    const run = folio(cwd, ["pack", "import", packFolder()]);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("--into");
    // Nothing was silently written into the cwd.
    expect(existsSync(join(cwd, "folio.toml"))).toBe(false);
    expect(existsSync(join(cwd, "templates"))).toBe(false);
  }, 60_000);

  it("without --into installs into an existing workspace around the cwd", () => {
    const cwd = mkdtempSync(join(tmpdir(), "folio-pack-inws-"));
    roots.push(cwd);
    writeFileSync(join(cwd, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
    const run = folio(cwd, ["pack", "import", packFolder()]);
    expect(run.status, run.stderr).toBe(0);
    expect(existsSync(join(cwd, "templates", "tiny", "pack.json"))).toBe(true);
  }, 60_000);
});
