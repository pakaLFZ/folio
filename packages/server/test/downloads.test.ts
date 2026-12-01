import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Router } from "../src/httpkit.js";
import { DownloadStore, downloadRoutes, downloadsOf } from "../src/downloads.js";
import { exportDeckPdf, pdfRoutes, type PrintedDeck } from "../src/pdf.js";
import type { DeckStore } from "../src/deckstore.js";
import type { FolioApp } from "../src/app.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A deck folder and an app holding it, served with the PDF and download routes. */
async function serve() {
  const root = mkdtempSync(join(tmpdir(), "folio-dl-"));
  roots.push(root);
  const dir = join(root, "decks", "talk");
  mkdirSync(dir, { recursive: true });
  const store = { token: "abcd1234", dir } as DeckStore;
  const app = { workspace: { decks: new Map([[store.token, store]]) } } as unknown as FolioApp;
  const printed: PrintedDeck = { pdf: Buffer.from("%PDF-fake bytes"), measured: { s001: { rev: "r", slots: [] } }, warnings: [] };
  const router = new Router();
  pdfRoutes(router, app, (s) => exportDeckPdf(s, async () => ["s001/plot"], async () => printed));
  downloadRoutes(router, app);
  const server = createServer((req, res) => void router.handle(req, res, new URL(req.url!, "http://x"), new URL(req.url!, "http://x").pathname));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { root, store, app, server, base };
}

describe("export download links", () => {
  it("answers a link with ?link=1 that serves the file once, with its length and name", async () => {
    const { root, store, app, server, base } = await serve();
    try {
      const res = await fetch(`${base}/${store.token}/export-pdf?link=1`, { method: "POST" });
      expect(res.status).toBe(200);
      const link = await res.json();
      expect(link).toMatchObject({ file: "talk.pdf", bytes: 15, slides: 1, warnings: 0, stale: ["s001/plot"] });
      expect(link.url).toMatch(/^abcd1234\/downloads\/[0-9a-f]{32}$/);
      const got = await fetch(`${base}/${link.url}`);
      expect(got.status).toBe(200);
      expect(got.headers.get("content-length")).toBe("15");
      expect(got.headers.get("content-disposition")).toBe('attachment; filename="talk.pdf"');
      expect(got.headers.get("content-type")).toBe("application/pdf");
      expect(Buffer.from(await got.arrayBuffer()).toString("utf8")).toBe("%PDF-fake bytes");
      await new Promise((r) => setTimeout(r, 50));
      expect((await fetch(`${base}/${link.url}`)).status).toBe(404);
      expect(downloadsOf(app).size).toBe(0);
      expect(readdirSync(join(root, "decks", "talk"))).toEqual([]);
    } finally {
      server.close();
      downloadsOf(app).close();
    }
  });

  it("refuses another deck's or an unknown id", async () => {
    const { store, app, server, base } = await serve();
    try {
      const link = await (await fetch(`${base}/${store.token}/export-pdf?link=1`, { method: "POST" })).json();
      const id = link.url.split("/").pop();
      expect((await fetch(`${base}/ffff0000/downloads/${id}`)).status).toBe(404);
      expect((await fetch(`${base}/${store.token}/downloads/${"0".repeat(32)}`)).status).toBe(404);
      expect((await fetch(`${base}/${link.url}`)).status).toBe(200);
    } finally {
      server.close();
      downloadsOf(app).close();
    }
  });

  it("still answers the bytes themselves without ?link=1", async () => {
    const { store, app, server, base } = await serve();
    try {
      const res = await fetch(`${base}/${store.token}/export-pdf`, { method: "POST" });
      expect(res.headers.get("x-folio-stale")).toBe("s001/plot");
      expect(Buffer.from(await res.arrayBuffer()).toString("utf8")).toBe("%PDF-fake bytes");
      expect(downloadsOf(app).size).toBe(0);
    } finally {
      server.close();
    }
  });
});

describe("DownloadStore", () => {
  it("forgets an unfetched link after its time and removes its folder on close", () => {
    let now = 0;
    const store = new DownloadStore(1000, () => now);
    store.put("abcd1234", "a.pdf", "application/pdf", Buffer.from("x"));
    expect(store.size).toBe(1);
    now = 999;
    store.sweep();
    expect(store.size).toBe(1);
    now = 1000;
    store.sweep();
    expect(store.size).toBe(0);
    store.put("abcd1234", "b.pdf", "application/pdf", Buffer.from("y"));
    const dir = readdirSync(tmpdir()).filter((d) => d.startsWith("folio-downloads-")).map((d) => join(tmpdir(), d));
    store.close();
    expect(store.size).toBe(0);
    expect(dir.filter(existsSync).length).toBeLessThan(dir.length);
  });
});
