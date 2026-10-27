import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DeckStore } from "../src/deckstore.js";

describe("DeckStore.newSlide", () => {
  it("appends at the end when `after` names a slide that is gone, as pasteSlides does", async () => {
    const dir = join(mkdtempSync(join(tmpdir(), "folio-newslide-")), "talk");
    const store = DeckStore.create(dir, "Talk", "plain@1");
    await store.newSlide("plain", {}, "test");
    await store.newSlide("plain", {}, "test");
    // `after` names a slide that no longer exists (a parallel worker archived it).
    const made = await store.newSlide("plain", {}, "test", "s999");
    expect(made.id).toBe("s003");
    expect(store.slideIds()).toEqual(["s001", "s002", "s003"]);
  });

  it("still inserts after a live slide", async () => {
    const dir = join(mkdtempSync(join(tmpdir(), "folio-newslide-")), "talk");
    const store = DeckStore.create(dir, "Talk", "plain@1");
    await store.newSlide("plain", {}, "test");
    await store.newSlide("plain", {}, "test");
    await store.newSlide("plain", {}, "test", "s001");
    expect(store.slideIds()).toEqual(["s001", "s003", "s002"]);
  });
});
