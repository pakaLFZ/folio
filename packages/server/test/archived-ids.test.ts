import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { archivedSlideIds, DeckStore } from "../src/deckstore.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

describe("archivedSlideIds", () => {
  it("lists slide files and skips `.order.json` sidecars and other entries", () => {
    const root = mkdtempSync(join(tmpdir(), "folio-archived-"));
    roots.push(root);
    const day = join(root, "2026-01-02");
    mkdirSync(join(day, "nested"), { recursive: true });
    writeFileSync(join(day, "s001.json"), "{}");
    writeFileSync(join(day, "s001.order.json"), "{}");
    writeFileSync(join(day, "s007.json"), "{}");
    writeFileSync(join(day, "s007.order.json"), "{}");
    writeFileSync(join(day, "readme.txt"), "not a slide");
    writeFileSync(join(day, "nested", "s010.json"), "{}");

    expect([...archivedSlideIds(root)].sort()).toEqual(["s001", "s007"]);
  });

  it("returns an empty list when there is no archive directory", () => {
    const root = mkdtempSync(join(tmpdir(), "folio-archived-"));
    roots.push(root);
    expect(archivedSlideIds(join(root, ".archive"))).toEqual([]);
  });
});

describe("DeckStore id allocation against the archive", () => {
  it("does not treat an archived slide's `.order.json` sidecar as a reserved id", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-archived-"));
    roots.push(root);
    const dir = join(root, "talk");
    const store = DeckStore.create(dir, "Talk", "plain@1");
    await store.newSlide("plain", {}, "test");
    await store.archiveSlide("s001", "test");

    expect([...archivedSlideIds(join(dir, "slides", ".archive"))].sort()).toEqual(["s001"]);
    const made = await store.newSlide("plain", {}, "test");
    expect(made.id).toBe("s002");
  });
});
