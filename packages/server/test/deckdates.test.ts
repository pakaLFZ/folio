import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FolioApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createdAt, markOpened, openedAt } from "../src/deckdates.js";
import { DeckStore } from "../src/deckstore.js";
import { buildRouter } from "../src/server.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

function workspaceRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-dates-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  return root;
}

describe("deck dates", () => {
  it("gives the folder's birth, or the last edit when the files are older than the folder", () => {
    const dir = workspaceRoot();
    const born = Date.parse(createdAt(dir, "2100-01-01T00:00:00.000Z"));
    expect(Math.abs(born - Date.now())).toBeLessThan(60_000);
    expect(createdAt(dir, "2026-01-01T00:00:00.000Z")).toBe("2026-01-01T00:00:00.000Z");
  });

  it("keeps the opening time, null when never opened or malformed", () => {
    const dir = workspaceRoot();
    expect(openedAt(dir)).toBeNull();
    markOpened(dir, new Date("2026-12-23T10:00:00Z"));
    expect(openedAt(dir)).toBe("2026-12-23T10:00:00.000Z");
    mkdirSync(join(dir, ".folio"), { recursive: true });
    writeFileSync(join(dir, ".folio/opened.json"), "{");
    expect(openedAt(dir)).toBeNull();
  });
});

describe("opening a deck", () => {
  it("is dated by a tab that shows the deck, not by a hidden tab, a heartbeat or a plain page read", async () => {
    const root = workspaceRoot();
    const store = DeckStore.create(join(root, "decks/talk"), "Talk", "plain@1");
    const app = new FolioApp(loadConfig(root));
    const router = buildRouter(app, { prefix: "" });
    const server = createServer((req, res) => void router.handle(req, res, new URL(req.url!, "http://x"), new URL(req.url!, "http://x").pathname));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const report = (visible: boolean) => fetch(`${base}/api/viewing`, { method: "POST", body: JSON.stringify({ tab: "t1", token: store.token, slide: null, mode: "edit", slot: null, slides: [], visible, focused: visible }) });
    const opened = async () => (await (await fetch(`${base}/api/decks`)).json()).decks[0].openedAt as string | null;
    try {
      await fetch(`${base}/${store.token}/`);
      expect((await report(false)).status).toBe(200);
      expect(await opened()).toBeNull();
      await report(true);
      const first = await opened();
      expect(Date.now() - Date.parse(first!)).toBeLessThan(10_000);
      await new Promise((r) => setTimeout(r, 15));
      await report(true);
      expect(await opened()).toBe(first);
    } finally {
      server.close();
      await app.close();
    }
  });
});
