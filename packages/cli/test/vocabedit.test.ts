import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeSlideSpec } from "@folio/core";
import { vocabCommand } from "../src/vocabcmds.js";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-vocabedit-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee02", title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "First" })));
  return root;
}

const bank = (root: string) => readFileSync(join(root, "decks/talk/vocabulary.md"), "utf8");

/** Run `folio vocab` in-process the way main does, returning the exit code and its output. */
async function vocab(args: string[]): Promise<{ status: number; stdout: string; stderr: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const o = vi.spyOn(process.stdout, "write").mockImplementation((s) => (out.push(String(s)), true));
  const e = vi.spyOn(process.stderr, "write").mockImplementation((s) => (err.push(String(s)), true));
  try {
    return { status: await vocabCommand(args), stdout: out.join(""), stderr: err.join("") };
  } catch (error) {
    return { status: 2, stdout: out.join(""), stderr: `folio vocab: ${(error as Error).message}\n` };
  } finally {
    o.mockRestore();
    e.mockRestore();
  }
}

describe("folio vocab edit", () => {
  it("rewrites one own row's never words in place", async () => {
    const root = workspace();
    const deck = join(root, "decks/talk");
    const added = await vocab(["add", deck, "--use", "pore throat", "--never", "pore-throat, porethroat"]);
    expect(added.status, added.stderr).toBe(0);
    expect(bank(root)).toContain("| pore throat | pore-throat, porethroat |");

    const edited = await vocab(["edit", deck, "--use", "pore throat", "--never", "pore-throat, porethroat, pore throat"]);
    expect(edited.status, edited.stderr).toBe(0);
    expect(bank(root)).toContain("| pore throat | pore-throat, porethroat, pore throat |");
    expect(bank(root)).not.toContain("| pore throat | pore-throat, porethroat |");
  });

  it("rewrites only the quote, keeping the date and slide", async () => {
    const root = workspace();
    const deck = join(root, "decks/talk");
    await vocab(["add", deck, "--use", "pore throat", "--never", "pore-throat", "--quote", "first words", "--slide", "s001"]);
    const edited = await vocab(["edit", deck, "--use", "pore throat", "--quote", "better words"]);
    expect(edited.status, edited.stderr).toBe(0);
    expect(bank(root)).toContain('user: "better words"');
    expect(bank(root)).toContain("slide s001");
    expect(bank(root)).not.toContain("first words");
  });

  it("refuses naming the word the deck has no own row for", async () => {
    const root = workspace();
    const deck = join(root, "decks/talk");
    const run = await vocab(["edit", deck, "--use", "missing", "--never", "x"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('no word "missing"');
  });

  it("reports nothing changed when the words already match", async () => {
    const root = workspace();
    const deck = join(root, "decks/talk");
    await vocab(["add", deck, "--use", "pore throat", "--never", "pore-throat"]);
    const run = await vocab(["edit", deck, "--use", "pore throat", "--never", "pore-throat"]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("nothing changed");
  });
});
