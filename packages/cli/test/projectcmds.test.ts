import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { DeckStore } from "@folio/server";
import { projectCommand } from "../src/projectcmds.js";

/** A workspace folder with a folio.toml and a decks dir. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-project-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  return root;
}

/** Run `folio project` in this process the way main does: a thrown error is exit 2 on stderr. */
async function folioProject(root: string, args: string[]): Promise<{ status: number; stdout: string; stderr: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
  const o = vi.spyOn(process.stdout, "write").mockImplementation((s) => out.push(String(s)) > 0);
  const e = vi.spyOn(process.stderr, "write").mockImplementation((s) => err.push(String(s)) > 0);
  try {
    return { status: await projectCommand(args), stdout: out.join(""), stderr: err.join("") };
  } catch (error) {
    return { status: 2, stdout: out.join(""), stderr: `folio project: ${(error as Error).message}\n` };
  } finally {
    o.mockRestore();
    e.mockRestore();
    cwd.mockRestore();
  }
}

describe("folio project", () => {
  it("creates a project with its project.json, and lists it empty", async () => {
    const root = workspace();
    const created = await folioProject(root, ["create", "Research"]);
    expect(created.status, created.stderr).toBe(0);
    expect(created.stdout).toBe("created decks/research\n");
    expect(JSON.parse(readFileSync(join(root, "decks/research/project.json"), "utf8"))).toEqual({ name: "research" });

    const listed = await folioProject(root, ["list"]);
    expect(listed.status).toBe(0);
    expect(listed.stdout).toBe("research\n  (empty)\n");
  });

  it("moves a deck into and out of a project, keeping its token", async () => {
    const root = workspace();
    const store = DeckStore.create(join(root, "decks/talk"), "Talk", "plain@1");
    await folioProject(root, ["create", "Research"]);

    const into = await folioProject(root, ["move", "decks/talk", "--into", "Research"]);
    expect(into.status, into.stderr).toBe(0);
    expect(into.stdout).toBe("decks/talk -> decks/research/talk\n");
    expect(existsSync(join(root, "decks/research/talk/deck.json"))).toBe(true);
    expect(new DeckStore(join(root, "decks/research/talk")).token).toBe(store.token);

    const out = await folioProject(root, ["move", "decks/research/talk", "--out"]);
    expect(out.status, out.stderr).toBe(0);
    expect(out.stdout).toBe("decks/research/talk -> decks/talk\n");
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);
  });

  it("refuses a bad create and a bad move, writing nothing", async () => {
    const root = workspace();
    DeckStore.create(join(root, "decks/talk"), "Talk", "plain@1");
    await folioProject(root, ["create", "Research"]);

    expect((await folioProject(root, ["create", "research"])).stderr).toMatch(/already exists/);
    expect((await folioProject(root, ["create", "a/b"])).stderr).toMatch(/may not contain/);
    expect((await folioProject(root, ["move", "decks/talk", "--into", "Nope"])).stderr).toMatch(/does not exist/);
    expect((await folioProject(root, ["move", "decks/talk", "--out"])).stderr).toMatch(/already outside/);
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);
  });

  it("prints the grouped decks with --json", async () => {
    const root = workspace();
    DeckStore.create(join(root, "decks/research/talk"), "Talk", "plain@1");
    const listed = await folioProject(root, ["list", "--json"]);
    const body = JSON.parse(listed.stdout) as { projects: { name: string; decks: { token: string; project: string | null }[] }[] };
    expect(body.projects).toEqual([{ name: "research", decks: [expect.objectContaining({ project: "research" })] }]);
  });
});
