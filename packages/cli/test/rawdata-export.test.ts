import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeSlideSpec, RAW_DATA_LIMIT_BYTES, type DeckExportManifest } from "@folio/core";
import { exportDeckCommand } from "../src/deckexport.js";
import { importDeckCommand } from "../src/deckimport.js";

const plain = fileURLToPath(new URL("../../server/packs/plain", import.meta.url));
const RAW = "fig/camera/plot.json";
const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const scratch = (name: string) => {
  const dir = mkdtempSync(join(tmpdir(), `folio-${name}-`));
  roots.push(dir);
  return dir;
};

/** A workspace with the plain pack and a deck holding one raw file (just over the limit), its secondary data and a figure. */
function workspace(): string {
  const root = scratch("rawdata");
  cpSync(plain, join(root, "templates/plain"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  mkdirSync(join(deck, "fig/camera"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee01", title: "Talk", template: "plain@1", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("title", { title: "First" })));
  writeFileSync(join(deck, RAW), "");
  truncateSync(join(deck, RAW), RAW_DATA_LIMIT_BYTES + 1);
  writeFileSync(join(deck, "fig/camera/plot.csv"), "x,y\n1,2\n");
  return root;
}

/** Run a command, returning its exit code and what it printed. */
async function printed(run: () => Promise<number>): Promise<{ code: number; out: string }> {
  const out: string[] = [];
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
  try {
    return { code: await run(), out: out.join("") };
  } finally {
    spy.mockRestore();
  }
}

const manifestOf = (zip: string): DeckExportManifest => JSON.parse(Buffer.from(unzipSync(readFileSync(zip))["manifest.json"]!).toString("utf8"));

describe("folio deck export and raw data", () => {
  it("leaves raw data out by default, records and prints it, and folio deck import accepts the zip", async () => {
    const root = workspace();
    const zip = join(scratch("rawdata-out"), "talk.folio.zip");
    const { code, out } = await printed(() => exportDeckCommand([join(root, "decks/talk"), "--out", zip]));
    expect(code).toBe(0);
    expect(out).toContain(`left out raw data: ${RAW} (5.0 MB)`);
    expect(out).toContain("--include-raw");
    const manifest = manifestOf(zip);
    expect(manifest.skippedRaw).toEqual([{ path: RAW, bytes: RAW_DATA_LIMIT_BYTES + 1 }]);
    expect(manifest.options.raw).toBe(false);
    expect(Object.keys(manifest.files)).toContain("decks/talk/fig/camera/plot.csv");
    expect(Object.keys(manifest.files)).not.toContain(`decks/talk/${RAW}`);
    expect(Buffer.from(unzipSync(readFileSync(zip))["README.md"]!).toString("utf8")).toContain(`\`${RAW}\``);

    const into = scratch("rawdata-into");
    const imported = await printed(() => importDeckCommand([zip, "--into", into]));
    expect(imported.code).toBe(0);
    expect(imported.out).toContain(`not in the zip: ${RAW}`);
    expect(existsSync(join(into, "decks/talk/fig/camera/plot.csv"))).toBe(true);
    expect(existsSync(join(into, "decks/talk", RAW))).toBe(false);
  }, 30_000);

  it("carries raw data with --include-raw", async () => {
    const root = workspace();
    const zip = join(scratch("rawdata-raw"), "talk.folio.zip");
    const { code, out } = await printed(() => exportDeckCommand([join(root, "decks/talk"), "--out", zip, "--include-raw"]));
    expect(code).toBe(0);
    expect(out).not.toContain("left out raw data");
    const manifest = manifestOf(zip);
    expect(manifest.skippedRaw).toEqual([]);
    expect(manifest.options.raw).toBe(true);
    expect(Object.keys(manifest.files)).toContain(`decks/talk/${RAW}`);
  }, 30_000);
});
