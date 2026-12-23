import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyDir, createDeck, DeckStore, loadConfig, readMarks, unsentEdits } from "@folio/server";
import { exportDeckCommand } from "../src/deckexport.js";
import { offlineCommand, UNSENT } from "../src/frontcmd.js";

const roots: string[] = [];
afterEach(() => (vi.restoreAllMocks(), roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true }))));

describe("folio offline install", () => {
  it("puts an export in as the deck's copy, refreshes it, and leaves one with unsent edits alone", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const base = mkdtempSync(join(tmpdir(), "folio-install-"));
    roots.push(base);
    const there = join(base, "host");
    const root = join(base, "copies");
    mkdirSync(there);
    writeFileSync(join(there, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
    const { store } = createDeck(loadConfig(there), join(there, "decks/talk"), "Talk", "plain@1");
    const { id } = await store.newSlide("figure", { title: "One" }, "agent");
    const install = async (name: string) => {
      const zip = join(base, name);
      await exportDeckCommand([store.dir, "--out", zip]);
      return offlineCommand(["install", zip, "--root", root, "--token", store.token]);
    };
    expect(await install("1.folio.zip")).toBe(0);
    const copy = new DeckStore(copyDir(root, store.token));
    expect([copy.token, copy.readSlide(id)!.rev]).toEqual([store.token, store.readSlide(id)!.rev]);
    expect(readMarks(root, store.token).slides[id]!.remote).toBe(store.readSlide(id)!.rev);
    await store.newSlide("figure", { title: "Two" }, "agent");
    expect(await install("2.folio.zip")).toBe(0);
    expect(new DeckStore(copy.dir).slideIds()).toHaveLength(2);
    await new DeckStore(copy.dir).archiveSlide(id, "user");
    expect(await install("3.folio.zip")).toBe(UNSENT);
    expect([unsentEdits(root, store.token) > 0, new DeckStore(copy.dir).slideIds().length, existsSync(join(root, `.incoming-${store.token}`))]).toEqual([true, 1, false]);
  }, 30_000);
});
