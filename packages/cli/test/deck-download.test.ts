import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { makeSlideSpec } from "@folio/core";
import { deckExportRoutes, FolioApp, loadConfig, Router } from "@folio/server";
import { strFromU8, unzipSync } from "fflate";
import { importDeckCommand } from "../src/deckimport.js";
import { fileURLToPath } from "node:url";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const scratch = (name: string) => {
  const dir = mkdtempSync(join(tmpdir(), `folio-${name}-`));
  roots.push(dir);
  return dir;
};

function workspace(): string {
  const root = scratch("download");
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee00", title: "Talk", template: "nus-icl@2", order: ["s001", "s002"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "First" })));
  writeFileSync(join(deck, "slides/s002.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "Second" })));
  return root;
}

const listing = (dir: string) => readdirSync(dir, { recursive: true }).map(String).sort();

describe("POST /<deck>/export-folio", () => {
  it("streams the folio deck archive, writes nothing into the workspace, and folio deck import accepts it", async () => {
    const root = workspace();
    const app = new FolioApp(loadConfig(root));
    const router = new Router();
    deckExportRoutes(router, app);
    const server = createServer((req, res) => void router.handle(req, res, new URL(req.url!, "http://x"), new URL(req.url!, "http://x").pathname));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    try {
      const store = app.workspace.findDeck("talk")!;
      app.warnings.deckWarnings(store);
      const before = listing(root);
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${store.token}/export-folio`, { method: "POST" });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/zip");
      expect(res.headers.get("content-disposition")).toBe('attachment; filename="talk.folio.zip"');
      expect(res.headers.get("x-folio-file")).toBe("talk.folio.zip");
      expect(res.headers.get("x-folio-slides")).toBe("2");
      expect(listing(root)).toEqual(before);

      const zip = join(scratch("download-file"), "talk.folio.zip");
      writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
      const into = scratch("download-into");
      expect(await importDeckCommand([zip, "--into", into])).toBe(0);
      expect(existsSync(join(into, "templates/nus-icl/pack.json"))).toBe(true);
      const imported = new FolioApp(loadConfig(into));
      try {
        const deck = imported.workspace.findDeck("talk")!;
        expect(deck.deck).toMatchObject({ id: "c0ffee00c0ffee00", title: "Talk", template: "nus-icl@2" });
        expect(deck.slideIds()).toEqual(["s001", "s002"]);
        expect(imported.workspace.packOf(deck)).toBeTruthy();
      } finally {
        await imported.close();
      }
    } finally {
      server.close();
      await app.close();
    }
  }, 30_000); // zips the pack's fonts and unzips them again: about 3.5 s alone, past the 5 s default under a full parallel run
});

describe("POST /<deck>/export-folio options", () => {
  const comment = { id: "c1", deck: "talk", slide: "s001", slideRev: "1", region: [0, 0, 0, 0], marks: [], components: [], shots: null, thread: [{ author: "user", at: "2026-10-28T00:00:00.000Z", text: "with-comments export check" }], status: "open", assignee: null, createdAt: "2026-10-28T00:00:00.000Z", updatedAt: "2026-10-28T00:00:00.000Z" };

  const serve = async (root: string, exportPdf?: Parameters<typeof deckExportRoutes>[2]) => {
    const app = new FolioApp(loadConfig(root));
    const router = new Router();
    deckExportRoutes(router, app, exportPdf);
    const server = createServer((req, res) => void router.handle(req, res, new URL(req.url!, "http://x"), new URL(req.url!, "http://x").pathname));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const store = app.workspace.findDeck("talk")!;
    return { app, server, base, store };
  };

  it("carries comments with ?comments=1 and leaves them out by default", async () => {
    const root = workspace();
    mkdirSync(join(root, "decks/talk/comments"), { recursive: true });
    writeFileSync(join(root, "decks/talk/comments/c1.json"), JSON.stringify(comment));
    const { app, server, base, store } = await serve(root);
    try {
      const zip = async (query: string) => {
        const res = await fetch(`${base}/${store.token}/export-folio${query}`, { method: "POST" });
        expect(res.status).toBe(200);
        return unzipSync(new Uint8Array(await res.arrayBuffer()));
      };
      const plain = await zip("");
      const withComments = await zip("?comments=1");
      expect(Object.keys(plain).some((p) => p.startsWith("decks/talk/comments/"))).toBe(false);
      expect(withComments["decks/talk/comments/c1.json"]).toBeTruthy();
    } finally {
      server.close();
      await app.close();
    }
  });

  it("refuses ?pdf=1 without a PDF exporter and embeds the bytes with one", async () => {
    const root = workspace();
    const without = await serve(root);
    try {
      const refused = await fetch(`${without.base}/${without.store.token}/export-folio?pdf=1`, { method: "POST" });
      expect(refused.status).toBe(501);
    } finally {
      without.server.close();
      await without.app.close();
    }
    const withPdf = await serve(root, async () => Buffer.from("%PDF-1.4 test"));
    try {
      const res = await fetch(`${withPdf.base}/${withPdf.store.token}/export-folio?pdf=1`, { method: "POST" });
      expect(res.status).toBe(200);
      const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
      expect(files["talk.pdf"]).toBeTruthy();
      const manifest = JSON.parse(strFromU8(files["manifest.json"]!));
      expect(manifest.options.pdf).toBe("talk.pdf");
    } finally {
      withPdf.server.close();
      await withPdf.app.close();
    }
  });
});
