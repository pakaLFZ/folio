import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { DeckStore } from "@folio/server";
import { folderCommand } from "../src/foldercmds.js";

/** A workspace folder with a folio.toml and a decks dir. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-folder-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  return root;
}

/** Run `folio folder` in this process the way main does: a thrown error is exit 2 on stderr. */
async function folioFolder(root: string, args: string[]): Promise<{ status: number; stdout: string; stderr: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
  const o = vi.spyOn(process.stdout, "write").mockImplementation((s) => out.push(String(s)) > 0);
  const e = vi.spyOn(process.stderr, "write").mockImplementation((s) => err.push(String(s)) > 0);
  try {
    return { status: await folderCommand(args), stdout: out.join(""), stderr: err.join("") };
  } catch (error) {
    return { status: 2, stdout: out.join(""), stderr: `folio folder: ${(error as Error).message}\n` };
  } finally {
    o.mockRestore();
    e.mockRestore();
    cwd.mockRestore();
  }
}

describe("folio folder", () => {
  it("creates a folder with its folder.json, and lists it empty", async () => {
    const root = workspace();
    const created = await folioFolder(root, ["create", "Research"]);
    expect(created.status, created.stderr).toBe(0);
    expect(created.stdout).toBe("created decks/research\n");
    expect(JSON.parse(readFileSync(join(root, "decks/research/folder.json"), "utf8"))).toEqual({ name: "Research" });

    const listed = await folioFolder(root, ["list"]);
    expect(listed.status).toBe(0);
    expect(listed.stdout).toBe("Research\n  (empty)\n");
  });

  it("moves a deck into and out of a folder, keeping its token", async () => {
    const root = workspace();
    const store = DeckStore.create(join(root, "decks/talk"), "Talk", "plain@1");
    await folioFolder(root, ["create", "Research"]);

    const into = await folioFolder(root, ["move", "decks/talk", "--into", "Research"]);
    expect(into.status, into.stderr).toBe(0);
    expect(into.stdout).toBe("decks/talk -> decks/research/talk\n");
    expect(existsSync(join(root, "decks/research/talk/deck.json"))).toBe(true);
    expect(new DeckStore(join(root, "decks/research/talk")).token).toBe(store.token);

    const out = await folioFolder(root, ["move", "decks/research/talk", "--out"]);
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout).toBe("decks/research/talk -> decks/talk\n");
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);
  });

  it("refuses a bad create and a bad move, writing nothing", async () => {
    const root = workspace();
    DeckStore.create(join(root, "decks/talk"), "Talk", "plain@1");
    await folioFolder(root, ["create", "Research"]);

    expect((await folioFolder(root, ["create", "research"])).stderr).toMatch(/already exists/);
    expect((await folioFolder(root, ["create", "a/b"])).stderr).toMatch(/may not contain/);
    expect((await folioFolder(root, ["move", "decks/talk", "--into", "Nope"])).stderr).toMatch(/does not exist/);
    expect((await folioFolder(root, ["move", "decks/talk", "--out"])).stderr).toMatch(/already outside/);
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);
  });

  it("prints the grouped decks with --json", async () => {
    const root = workspace();
    DeckStore.create(join(root, "decks/research/talk"), "Talk", "plain@1");
    const listed = await folioFolder(root, ["list", "--json"]);
    const body = JSON.parse(listed.stdout) as { folders: { name: string; decks: { token: string; folder: string | null }[] }[] };
    expect(body.folders).toEqual([{ name: "research", decks: [expect.objectContaining({ folder: "research" })] }]);
  });
});
