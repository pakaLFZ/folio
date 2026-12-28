import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { decksIn, older, workspaceWithDecks } from "../src/hostworkspace.js";

const BIN = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));
const AS_TERMINAL = "--import=data:text/javascript,process.stdout.isTTY=true";
const homes: string[] = [];

/** A home folder of the test's own. */
function home(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "folio-host-")));
  homes.push(dir);
  return dir;
}

function workspace(dir: string, decks: string[], port = 4320): string {
  mkdirSync(join(dir, "decks"), { recursive: true });
  writeFileSync(join(dir, "folio.toml"), `[workspace]\ndecks = "decks"\ntemplates = "templates"\n\n[server]\nport = ${port}\n`);
  for (const deck of decks) {
    mkdirSync(join(dir, "decks", deck), { recursive: true });
    writeFileSync(join(dir, "decks", deck, "deck.json"), "{}");
  }
  return dir;
}

const env = (at: string, more: Record<string, string> = {}) => ({ ...process.env, HOME: at, FOLIO_HOME: "", FOLIO_NO_OPEN: "1", ...more });
const run = (at: string, args: string[], more?: Record<string, string>) => spawnSync(process.execPath, [AS_TERMINAL, BIN, ...args], { cwd: at, env: env(at, more), encoding: "utf8" });
const record = (root: string) => JSON.parse(readFileSync(join(root, ".folio", "server.json"), "utf8")) as { pid: number; port: number; version?: string };

afterEach(() => {
  for (const dir of homes.splice(0)) {
    for (const root of [join(dir, "work", "decks-of-mine"), join(dir, "Documents", "folio"), join(dir, "folio-decks")]) run(dir, ["stop", root]);
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("the workspace a person already has", () => {
  it("is the one asked for only when it has decks, else the fullest in the home folder", () => {
    const at = home();
    const empty = workspace(join(at, "Documents", "folio"), []);
    expect(workspaceWithDecks(empty, at)).toBeNull();
    const few = workspace(join(at, "folio"), ["a"]);
    const mine = workspace(join(at, "work", "decks-of-mine"), ["a", "folder/b", "folder/deep/c"]);
    expect(decksIn(mine)).toBe(3);
    expect(workspaceWithDecks(empty, at)).toBe(mine);
    expect(workspaceWithDecks(undefined, at)).toBe(mine);
    expect(workspaceWithDecks(few, at)).toBe(few);
  });
});

describe("an older server", () => {
  it("is one with a lower version, or with none", () => {
    expect([older("0.2.1", "0.2.2"), older("0.10.0", "0.9.9"), older("", "0.0.1"), older("0.2.2", "0.2.2"), older("0.1.5-master.b5b", "0.2.0")]).toEqual([true, false, true, false, true]);
  });

  it("gives its place to this folio on the same port, and an equal one stays", async () => {
    const at = home();
    const mine = workspace(join(at, "work", "decks-of-mine"), [], 4700 + Math.floor(Math.random() * 90));
    expect(spawnSync(process.execPath, [BIN, "init-deck", "decks/a", "--title", "A"], { cwd: mine, env: env(at), encoding: "utf8" }).status).toBe(0);
    const app = { FOLIO_FIND: "1", FOLIO_TAKE_OVER: "1", FOLIO_HOME: join(at, "Documents", "folio") };
    const first = run(at, [], app);
    expect(first.stdout).toContain(`started folio for ${mine} at `);
    const was = record(mine);
    expect(run(at, [], app).stdout).toContain(`folio is serving ${mine} at `);
    expect(record(mine).pid).toBe(was.pid);
    writeFileSync(join(mine, ".folio", "server.json"), JSON.stringify({ ...was, version: undefined }));
    const moved = run(at, [], app);
    expect(moved.stdout).toContain("folio moved from an older one to ");
    expect(moved.stdout).toContain(`folio is serving ${mine} at http://127.0.0.1:${was.port}/`);
    expect(record(mine).port).toBe(was.port);
    expect(record(mine).pid).not.toBe(was.pid);
    expect(record(mine).version).toMatch(/^\d+\.\d+\.\d+/);
  }, 60_000);
});
