import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { FolioApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { DeckStore } from "../src/deckstore.js";
import { buildRouter } from "../src/server.js";
import { Workspace } from "../src/workspace.js";
import { createProject, listProjects, moveDeckIntoProject, projectFolders, projectName, projectNameProblem, projectSlug } from "../src/projects.js";

/** A workspace folder with a folio.toml and a decks dir. */
function tempWorkspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-projects-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  return root;
}

const deckIn = (root: string, rel: string, id = "c0ffee00c0ffee01") => DeckStore.create(join(root, rel), "Deck", "plain@1");

describe("project name and folder rules", () => {
  it("slugifies a name the way a deck title is slugified", () => {
    expect(projectSlug("  Research Talks! ")).toBe("research-talks");
    expect(projectSlug("***")).toBe("");
  });

  it("refuses a path, a dot name and Windows-reserved names, naming the rule", () => {
    expect(projectNameProblem("a/b")).toMatch(/may not contain/);
    expect(projectNameProblem("a\\b")).toMatch(/may not contain/);
    expect(projectNameProblem("..")).toMatch(/not be . or ../);
    expect(projectNameProblem(".hidden")).toMatch(/start with ./);
    expect(projectNameProblem("CON")).toMatch(/Windows-reserved/);
    expect(projectNameProblem("com3")).toMatch(/Windows-reserved/);
    expect(projectNameProblem("Research")).toBeNull();
  });

  it("names a deck's project from its folder, or none when it sits directly under decks/", () => {
    const root = tempWorkspace();
    expect(projectName(join(root, "decks/talk"), join(root, "decks"))).toBeNull();
    expect(projectName(join(root, "decks/research/talk"), join(root, "decks"))).toBe("research");
  });
});

describe("project folders and listing", () => {
  it("lists a marker folder and a folder holding a deck, skipping decks and hidden folders", () => {
    const root = tempWorkspace();
    createProject(loadConfig(root), "Research");
    deckIn(root, "decks/talk");
    mkdirSync(join(root, "decks/handmade/inner"), { recursive: true });
    DeckStore.create(join(root, "decks/handmade/inner"), "Inner", "plain@1");
    mkdirSync(join(root, "decks/.hidden"), { recursive: true });
    expect(projectFolders(join(root, "decks"))).toEqual(["handmade", "research"]);
  });

  it("groups mounted decks by project and includes empty projects", () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    createProject(config, "Empty");
    createProject(config, "Full");
    deckIn(root, "decks/talk");
    DeckStore.create(join(root, "decks/full/talk"), "Talk", "plain@1");
    const workspace = new Workspace(config);
    const projects = listProjects(workspace);
    expect(projects.map((p) => p.name)).toEqual(["empty", "full"]);
    expect(projects[1]!.decks.map((d) => d.token)).toEqual([new DeckStore(join(root, "decks/full/talk")).token]);
  });

  it("mounts decks one level deep and one project level deep", () => {
    const root = tempWorkspace();
    deckIn(root, "decks/top");
    DeckStore.create(join(root, "decks/proj/inner"), "Inner", "plain@1");
    const workspace = new Workspace(loadConfig(root));
    expect(workspace.decks.size).toBe(2);
    expect(workspace.findDeck("inner")).toBeTruthy();
    expect(workspace.findDeck("top")).toBeTruthy();
  });
});

describe("creating a project", () => {
  it("writes project.json and refuses a duplicate, a deck name and an empty name", () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    const made = createProject(config, "Research");
    expect(made.name).toBe("research");
    expect(JSON.parse(readFileSync(join(root, "decks/research/project.json"), "utf8"))).toEqual({ name: "research" });

    expect(() => createProject(config, "research")).toThrow(/already exists/);
    deckIn(root, "decks/talk");
    expect(() => createProject(config, "talk")).toThrow(/is a deck/);
    expect(() => createProject(config, "***")).toThrow(/at least one letter or digit/);
    expect(() => createProject(config, "a/b")).toThrow(/may not contain/);
  });
});

describe("moving a deck", () => {
  it("renames the folder into and out of a project, keeping the token, and refuses bad moves", () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    createProject(config, "Research");
    const store = deckIn(root, "decks/talk");
    const token = store.token;

    const into = moveDeckIntoProject(store, "Research", config);
    expect(into.token).toBe(token);
    expect(into.project).toBe("research");
    expect(existsSync(join(root, "decks/research/talk/deck.json"))).toBe(true);
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(false);

    const inside = new DeckStore(into.dir);
    expect(() => moveDeckIntoProject(inside, "Research", config)).toThrow(/already in project/);

    const out = moveDeckIntoProject(inside, null, config);
    expect(out.token).toBe(token);
    expect(out.project).toBeNull();
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);

    expect(() => moveDeckIntoProject(store, null, config)).toThrow(/already outside/);
    expect(() => moveDeckIntoProject(store, "Nope", config)).toThrow(/does not exist/);
  });

  it("refuses a move onto an existing folder name", () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    createProject(config, "Research");
    deckIn(root, "decks/talk");
    DeckStore.create(join(root, "decks/research/talk"), "Other", "plain@1");
    const store = new DeckStore(join(root, "decks/talk"));
    expect(() => moveDeckIntoProject(store, "Research", config)).toThrow(/already exists/);
  });
});

/** A workspace served by every route on a free port; set up disk state first. */
async function serve(root: string) {
  const app = new FolioApp(loadConfig(root));
  const router = buildRouter(app, { prefix: "" });
  const server = createServer((req, res) => void router.handle(req, res, new URL(req.url!, "http://x"), new URL(req.url!, "http://x").pathname));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { root, app, base, close: async () => (server.close(), await app.close()) };
}

describe("project routes", () => {
  it("lists projects with their decks and carries the project on every deck row", async () => {
    const root = tempWorkspace();
    createProject(loadConfig(root), "Research");
    const deck = deckIn(root, "decks/research/talk");
    const s = await serve(root);
    try {
      const decks = await (await fetch(`${s.base}/api/decks`)).json();
      expect(decks.decks[0]).toMatchObject({ token: deck.token, project: "research" });
      const projects = await (await fetch(`${s.base}/api/projects`)).json();
      expect(projects.projects).toEqual([{ name: "research", decks: [expect.objectContaining({ token: deck.token, project: "research" })] }]);
    } finally {
      await s.close();
    }
  });

  it("creates a project through the route and moves a deck into and out of it", async () => {
    const root = tempWorkspace();
    const deck = deckIn(root, "decks/talk");
    const s = await serve(root);
    try {
      const created = await fetch(`${s.base}/api/projects`, { method: "POST", body: JSON.stringify({ name: "Research" }) });
      expect(created.status).toBe(201);
      expect((await created.json()).name).toBe("research");

      const into = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ project: "research" }) });
      expect(into.status).toBe(200);
      expect((await into.json())).toMatchObject({ token: deck.token, project: "research", dir: "decks/research/talk" });
      expect(existsSync(join(s.root, "decks/research/talk/deck.json"))).toBe(true);

      const out = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ project: null }) });
      expect((await out.json()).project).toBeNull();
      expect(existsSync(join(s.root, "decks/talk/deck.json"))).toBe(true);
    } finally {
      await s.close();
    }
  });

  it("refuses a move onto an existing folder name through the route", async () => {
    const root = tempWorkspace();
    createProject(loadConfig(root), "Research");
    const deck = deckIn(root, "decks/talk");
    DeckStore.create(join(root, "decks/research/talk"), "Other", "plain@1");
    const s = await serve(root);
    try {
      const res = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ project: "research" }) });
      expect(res.status).toBe(409);
      expect((await res.json()).detail).toMatch(/already exists/);
    } finally {
      await s.close();
    }
  });
});
