import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RAW_DATA_LIMIT_BYTES } from "@folio/core";
import { deckDataWarnings, deckFileSizes } from "../src/deckdata.js";
import type { DeckStore } from "../src/deckstore.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A file of exactly `bytes` bytes, made by truncation so nothing is written byte by byte. */
function sized(dir: string, path: string, bytes: number): void {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, "");
  truncateSync(file, bytes);
}

/** A deck folder holding raw data, secondary data, images and hidden folders, and the store fields the rule reads. */
function deck(): DeckStore {
  const dir = mkdtempSync(join(tmpdir(), "folio-deckdata-"));
  roots.push(dir);
  sized(dir, "fig/camera/plot.json", RAW_DATA_LIMIT_BYTES + 1);
  sized(dir, "fig/camera/plot.csv", 2048);
  sized(dir, "fig/camera/edge.csv", RAW_DATA_LIMIT_BYTES);
  sized(dir, "fig/camera/plot.png", RAW_DATA_LIMIT_BYTES * 2);
  sized(dir, ".folio/hooks/0123456789abcdef.out.json", RAW_DATA_LIMIT_BYTES * 2);
  sized(dir, ".shots/s001.bin", RAW_DATA_LIMIT_BYTES * 2);
  sized(dir, "slides/.archive/s009.json", RAW_DATA_LIMIT_BYTES * 2);
  return { dir, stateDir: join(dir, ".folio"), token: "d1b2c3d4" } as unknown as DeckStore;
}

describe("deck file sizes", () => {
  it("lists visible files with their sizes and never walks a hidden folder", () => {
    const store = deck();
    const paths = deckFileSizes(store.dir).map((f) => f.path).sort();
    expect(paths).toEqual(["fig/camera/edge.csv", "fig/camera/plot.csv", "fig/camera/plot.json", "fig/camera/plot.png"]);
    expect(deckFileSizes(store.dir).find((f) => f.path === "fig/camera/plot.json")!.bytes).toBe(RAW_DATA_LIMIT_BYTES + 1);
  });
});

describe("deckDataWarnings", () => {
  it("warns once per raw file, leaving out images, files at the limit and hidden folders", () => {
    const store = deck();
    const run = deckDataWarnings(store);
    expect(run.map((w) => [w.code, w.args.path, w.state])).toEqual([["FOLIO-DAT-001", "fig/camera/plot.json", "new"]]);
  });

  it("keeps the last run, so a file already reported is unchanged and a removed one is absent", () => {
    const store = deck();
    deckDataWarnings(store);
    expect(deckDataWarnings(store).map((w) => w.state)).toEqual(["unchanged"]);
    truncateSync(join(store.dir, "fig/camera/plot.json"), 10);
    expect(deckDataWarnings(store).map((w) => w.state)).toEqual(["absent"]);
    expect(deckDataWarnings(store)).toEqual([]);
  });
});
