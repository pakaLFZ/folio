import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { makeSlideSpec } from "@folio/core";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));
const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));

/** Run the real CLI in one cwd, with optional stdin. */
function folio(cwd: string, args: string[], input?: string): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", input: input ?? "", stdio: ["pipe", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A workspace with one deck of three slides and no server. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-review-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee01", title: "Talk", template: "nus-icl@2", order: ["s001", "s002", "s003"] }));
  for (const id of ["s001", "s002", "s003"]) writeFileSync(join(deck, "slides", `${id}.json`), JSON.stringify(makeSlideSpec("note-figure", { title: `Slide ${id}` })));
  return root;
}

describe("folio review", () => {
  it("adds a review from stdin anchored on its first cite, lists it and puts it in the user's turn", () => {
    const root = workspace();
    const add = folio(root, ["review", "add", "decks/talk", "--worker", "w1", "-"], "The story jumps from @s003 back to @s002.\n");
    expect(add.status, add.stderr).toBe(0);
    expect(add.stdout).toMatch(/^c\S+ review by w1 on s003 \(p\. 3\), cites p\. 3 \(s003\), p\. 2 \(s002\); the user's turn/);
    const list = folio(root, ["review", "list", "decks/talk", "--json"]);
    expect(list.status, list.stderr).toBe(0);
    const reviews = JSON.parse(list.stdout).reviews as { kind: string; slide: string; page: number; turn: string; assignee: string; followers: string[] }[];
    expect(reviews.map((r) => [r.kind, r.slide, r.page, r.turn, r.assignee])).toEqual([["review", "s003", 3, "user", "w1"]]);
    expect(reviews[0]!.followers).toEqual(expect.arrayContaining(["w1", "user"]));
    expect(folio(root, ["review", "list", "decks/talk"]).stdout).toMatch(/^w1 \(1\)\n/);
    const inbox = JSON.parse(folio(root, ["inbox", "--json", "--status", "your-turn", "--kind", "review"]).stdout).rows as { view: string; kind: string }[];
    expect(inbox.map((r) => [r.view, r.kind])).toEqual([["review", "review"]]);
    expect(JSON.parse(folio(root, ["inbox", "--json", "--status", "review"]).stdout).rows).toHaveLength(1);
    expect(JSON.parse(folio(root, ["inbox", "--json", "--kind", "comment"]).stdout).rows).toHaveLength(0);
    expect(folio(root, ["inbox"]).stdout).toMatch(/^your-turn c\S+ review /);
  }, 60_000);

  it("takes --slide and --region, and defaults to the first slide without cites", () => {
    const root = workspace();
    expect(folio(root, ["review", "add", "decks/talk", "--worker", "w2", "--slide", "s002", "--region", "0,0,100,50", "Shorten", "the", "title"]).stdout).toContain("on s002 (p. 2)");
    expect(folio(root, ["review", "add", "decks/talk", "--worker", "w2", "Overall fine"]).stdout).toContain("on s001 (p. 1)");
    const reviews = JSON.parse(folio(root, ["review", "list", "decks/talk", "--json"]).stdout).reviews as { region: number[]; thread: { text: string }[] }[];
    expect(reviews.map((r) => [r.region, r.thread[0]!.text])).toEqual([[[0, 0, 100, 50], "Shorten the title"], [[0, 0, 960, 540], "Overall fine"]]);
  }, 60_000);

  it("refuses an unknown cite by name and writes nothing", () => {
    const root = workspace();
    const run = folio(root, ["review", "add", "decks/talk", "--worker", "w1", "See @s009 and @s002"]);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("unknown slide cites: @s009 (the deck has s001..s003)");
    expect(folio(root, ["review", "list", "decks/talk"]).stdout).toBe("no reviews\n");
  }, 60_000);
});
