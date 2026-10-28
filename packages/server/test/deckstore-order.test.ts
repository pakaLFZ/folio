import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { DeckStore } from "../src/deckstore.js";

describe("DeckStore.newSlide", () => {
  it("appends at the end when `after` names a slide that is gone, as pasteSlides does", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-newslide-"));
    roots.push(root);
    const dir = join(root, "talk");
    const store = DeckStore.create(dir, "Talk", "plain@1");
    await store.newSlide("plain", {}, "test");
    await store.newSlide("plain", {}, "test");
    // `after` names a slide that no longer exists (a parallel worker archived it).
    const made = await store.newSlide("plain", {}, "test", "s999");
    expect(made.id).toBe("s003");
    expect(store.slideIds()).toEqual(["s001", "s002", "s003"]);
  });

  it("still inserts after a live slide", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-newslide-"));
    roots.push(root);
    const dir = join(root, "talk");
    const store = DeckStore.create(dir, "Talk", "plain@1");
    await store.newSlide("plain", {}, "test");
    await store.newSlide("plain", {}, "test");
    await store.newSlide("plain", {}, "test", "s001");
    expect(store.slideIds()).toEqual(["s001", "s003", "s002"]);
  });
});
