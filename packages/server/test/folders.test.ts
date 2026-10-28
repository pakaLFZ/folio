import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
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
import { createFolder, listFolders, moveDeckIntoFolder, folderDirs, folderName, folderNameProblem, folderSlug } from "../src/folders.js";

/** A workspace folder with a folio.toml and a decks dir. */
function tempWorkspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-folders-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  return root;
}

const deckIn = (root: string, rel: string, id = "c0ffee00c0ffee01") => DeckStore.create(join(root, rel), "Deck", "plain@1");

const slideIn = (deckDir: string, id: string) => {
  mkdirSync(join(deckDir, "slides"), { recursive: true });
  writeFileSync(join(deckDir, "slides", `${id}.json`), "{}");
};

describe("folder name and folder rules", () => {
  it("slugifies a name the way a deck title is slugified", () => {
    expect(folderSlug("  Research Talks! ")).toBe("research-talks");
    expect(folderSlug("***")).toBe("");
  });

  it("refuses a path, a dot name and Windows-reserved names, naming the rule", () => {
    expect(folderNameProblem("a/b")).toMatch(/may not contain/);
    expect(folderNameProblem("a\\b")).toMatch(/may not contain/);
    expect(folderNameProblem("..")).toMatch(/not be . or ../);
    expect(folderNameProblem(".hidden")).toMatch(/start with ./);
    expect(folderNameProblem("CON")).toMatch(/Windows-reserved/);
    expect(folderNameProblem("com3")).toMatch(/Windows-reserved/);
    expect(folderNameProblem("Research")).toBeNull();
  });

  it("names a deck's folder from its folder, or none when it sits directly under decks/", () => {
    const root = tempWorkspace();
    expect(folderName(join(root, "decks/talk"), join(root, "decks"))).toBeNull();
    expect(folderName(join(root, "decks/research/talk"), join(root, "decks"))).toBe("research");
    createFolder(loadConfig(root), "Talks");
    expect(folderName(join(root, "decks/talks/talk"), join(root, "decks"))).toBe("Talks");
  });
});

describe("folders and listing", () => {
  it("lists a marker folder and a folder holding a deck, skipping decks and hidden folders", () => {
    const root = tempWorkspace();
    createFolder(loadConfig(root), "Research");
    deckIn(root, "decks/talk");
    mkdirSync(join(root, "decks/handmade/inner"), { recursive: true });
    DeckStore.create(join(root, "decks/handmade/inner"), "Inner", "plain@1");
    mkdirSync(join(root, "decks/.hidden"), { recursive: true });
    expect(folderDirs(join(root, "decks"))).toEqual(["handmade", "research"]);
  });

  it("groups mounted decks by folder and includes empty folders", () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    createFolder(config, "Empty");
    createFolder(config, "Full");
    deckIn(root, "decks/talk");
    DeckStore.create(join(root, "decks/full/talk"), "Talk", "plain@1");
    const workspace = new Workspace(config);
    const folders = listFolders(workspace);
    expect(folders.map((p) => p.name)).toEqual(["Empty", "Full"]);
    expect(folders[1]!.decks.map((d) => d.token)).toEqual([new DeckStore(join(root, "decks/full/talk")).token]);
  });

  it("mounts decks one level deep and one folder level deep", () => {
    const root = tempWorkspace();
    deckIn(root, "decks/top");
    DeckStore.create(join(root, "decks/proj/inner"), "Inner", "plain@1");
    const workspace = new Workspace(loadConfig(root));
    expect(workspace.decks.size).toBe(2);
    expect(workspace.findDeck("inner")).toBeTruthy();
    expect(workspace.findDeck("top")).toBeTruthy();
  });
});

describe("creating a folder", () => {
  it("writes folder.json and refuses a duplicate, a deck name and an empty name", () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    const made = createFolder(config, "Research");
    expect(made.name).toBe("Research");
    expect(made.slug).toBe("research");
    expect(JSON.parse(readFileSync(join(root, "decks/research/folder.json"), "utf8"))).toEqual({ name: "Research" });

    expect(() => createFolder(config, "research")).toThrow(/already exists/);
    deckIn(root, "decks/talk");
    expect(() => createFolder(config, "talk")).toThrow(/is a deck/);
    expect(() => createFolder(config, "***")).toThrow(/at least one letter or digit/);
    expect(() => createFolder(config, "a/b")).toThrow(/may not contain/);
  });
});

describe("moving a deck", () => {
  it("renames the folder into and out of a folder, keeping the token, and refuses bad moves", async () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    createFolder(config, "Research");
    const store = deckIn(root, "decks/talk");
    const token = store.token;

    const into = await moveDeckIntoFolder(store, "Research", config);
    expect(into.token).toBe(token);
    expect(into.folder).toBe("Research");
    expect(existsSync(join(root, "decks/research/talk/deck.json"))).toBe(true);
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(false);

    const inside = new DeckStore(into.dir);
    await expect(moveDeckIntoFolder(inside, "Research", config)).rejects.toThrow(/already in folder/);

    const out = await moveDeckIntoFolder(inside, null, config);
    expect(out.token).toBe(token);
    expect(out.folder).toBeNull();
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);

    await expect(moveDeckIntoFolder(store, null, config)).rejects.toThrow(/already outside/);
    await expect(moveDeckIntoFolder(store, "Nope", config)).rejects.toThrow(/does not exist/);
  });

  it("refuses a move onto an existing folder name", async () => {
    const root = tempWorkspace();
    const config = loadConfig(root);
    createFolder(config, "Research");
    deckIn(root, "decks/talk");
    DeckStore.create(join(root, "decks/research/talk"), "Other", "plain@1");
    const store = new DeckStore(join(root, "decks/talk"));
    await expect(moveDeckIntoFolder(store, "Research", config)).rejects.toThrow(/already exists/);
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

describe("folder routes", () => {
  it("lists folders with their decks and carries the folder on every deck row", async () => {
    const root = tempWorkspace();
    createFolder(loadConfig(root), "Research");
    const deck = deckIn(root, "decks/research/talk");
    const s = await serve(root);
    try {
      const decks = await (await fetch(`${s.base}/api/decks`)).json();
      expect(decks.decks[0]).toMatchObject({ token: deck.token, folder: "Research" });
      const folders = await (await fetch(`${s.base}/api/folders`)).json();
      expect(folders.folders).toEqual([{ name: "Research", decks: [expect.objectContaining({ token: deck.token, folder: "Research" })] }]);
    } finally {
      await s.close();
    }
  });

  it("creates a folder through the route and moves a deck into and out of it", async () => {
    const root = tempWorkspace();
    const deck = deckIn(root, "decks/talk");
    const s = await serve(root);
    try {
      const created = await fetch(`${s.base}/api/folders`, { method: "POST", body: JSON.stringify({ name: "Research" }) });
      expect(created.status).toBe(201);
      expect((await created.json()).name).toBe("Research");

      const into = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ folder: "research" }) });
      expect(into.status).toBe(200);
      expect((await into.json())).toMatchObject({ token: deck.token, folder: "Research", dir: "decks/research/talk" });
      expect(existsSync(join(s.root, "decks/research/talk/deck.json"))).toBe(true);

      const out = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ folder: null }) });
      expect((await out.json()).folder).toBeNull();
      expect(existsSync(join(s.root, "decks/talk/deck.json"))).toBe(true);
    } finally {
      await s.close();
    }
  });

  it("refuses a move onto an existing folder name through the route", async () => {
    const root = tempWorkspace();
    createFolder(loadConfig(root), "Research");
    const deck = deckIn(root, "decks/talk");
    DeckStore.create(join(root, "decks/research/talk"), "Other", "plain@1");
    const s = await serve(root);
    try {
      const res = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ folder: "research" }) });
      expect(res.status).toBe(409);
      expect((await res.json()).detail).toMatch(/already exists/);
    } finally {
      await s.close();
    }
  });

  it("keeps the deck's slides and manifest after a move while the server watches", async () => {
    const root = tempWorkspace();
    createFolder(loadConfig(root), "Research");
    const deck = deckIn(root, "decks/talk");
    slideIn(join(root, "decks/talk"), "s001");
    slideIn(join(root, "decks/talk"), "s002");
    const s = await serve(root);
    s.app.watchDecks();
    try {
      const before = await (await fetch(`${s.base}/${deck.token}/manifest`)).json();
      expect(before.slides.map((x: { id: string }) => x.id)).toEqual(["s001", "s002"]);

      const res = await fetch(`${s.base}/api/decks/${deck.token}/move`, { method: "POST", body: JSON.stringify({ folder: "research" }) });
      expect(res.status).toBe(200);

      const store = s.app.workspace.decks.get(deck.token)!;
      expect(store.dir).toBe(join(s.root, "decks/research/talk"));
      expect(store.slideIds()).toEqual(["s001", "s002"]);

      const after = await (await fetch(`${s.base}/${deck.token}/manifest`)).json();
      expect(after.slides.map((x: { id: string }) => x.id)).toEqual(["s001", "s002"]);
    } finally {
      await s.close();
    }
  });

  it("rebuilds the manifest when a deck's store is remounted at a new folder", async () => {
    const root = tempWorkspace();
    const deck = deckIn(root, "decks/talk");
    slideIn(join(root, "decks/talk"), "s001");
    slideIn(join(root, "decks/talk"), "s002");
    const s = await serve(root);
    try {
      const appStore = s.app.workspace.decks.get(deck.token)!;
      expect(s.app.freshManifest(appStore).map((e) => e.id)).toEqual(["s001", "s002"]);

      // what the workspace watcher does after an outside writer renames the folder
      mkdirSync(join(s.root, "decks/research"), { recursive: true });
      renameSync(join(s.root, "decks/talk"), join(s.root, "decks/research/talk"));
      const next = new DeckStore(join(s.root, "decks/research/talk"));
      s.app.workspace.unmount(appStore);
      s.app.workspace.mount(next);

      expect(s.app.freshManifest(next).map((e) => e.id)).toEqual(["s001", "s002"]);
    } finally {
      await s.close();
    }
  });
});
