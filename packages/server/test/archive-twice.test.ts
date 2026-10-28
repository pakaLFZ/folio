import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { archiveComment } from "../src/comments/store.js";
import type { DeckStore } from "../src/deckstore.js";

describe("archiveComment", () => {
  it("leaves an already archived comment where it is", () => {
    const dir = mkdtempSync(join(tmpdir(), "folio-archive-"));
    roots.push(dir);
    mkdirSync(join(dir, "comments"));
    writeFileSync(join(dir, "comments", "c1.json"), "{}");
    const store = { dir } as unknown as DeckStore;
    const first = archiveComment(store, "c1");
    expect(archiveComment(store, "c1")).toBe(first);
  });
});
