import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { deckToken, makeSlideSpec, revisionOf } from "@folio/core";

const bin = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));
const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));

/** Run the real CLI, isolated to one cwd. */
function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A workspace with one deck, and one open comment whose slide is unchanged. */
function workspace(): { root: string; cid: string } {
  const root = mkdtempSync(join(tmpdir(), "folio-reply-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee00", title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  const slidePath = join(deck, "slides/s001.json");
  writeFileSync(slidePath, JSON.stringify(makeSlideSpec("note-figure", { title: "First" })));
  const rev = revisionOf(readFileSync(slidePath, "utf8"));
  mkdirSync(join(deck, "comments"), { recursive: true });
  const cid = "cmvtest0001";
  writeFileSync(join(deck, "comments", `${cid}.json`), JSON.stringify({
    id: cid, deck: deckToken("c0ffee00c0ffee00"), slide: "s001", slideRev: rev, region: [0, 0, 960, 540], marks: [], components: [], shots: null,
    thread: [{ author: "user", at: "2026-10-28T00:00:00.000Z", text: "please use a line plot", slideRev: rev }],
    status: "open", assignee: null, followers: ["user", "agent"], createdAt: "2026-10-28T00:00:00.000Z", updatedAt: "2026-10-28T00:00:00.000Z",
  }));
  return { root, cid };
}

describe("folio comment reply without a server", () => {
  it("stores a text-only reply without the web app build noise", () => {
    const { root, cid } = workspace();
    const run = folio(root, ["comment", "reply", cid, "I recommend the line plot"]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain(`${cid} `);
    expect(run.stdout).toContain("2 messages");
    // The reply only appends text; it must not demand the web app or print the
    // scary "not built" line that implies the command failed.
    expect(run.stderr).not.toContain("web app is not built");
    expect(run.stderr).not.toContain("build:web");
  }, 60_000);

  it("still marks answered with --answered and no web build", () => {
    const { root, cid } = workspace();
    const run = folio(root, ["comment", "reply", cid, "done here", "--answered"]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("answered");
    expect(run.stderr).not.toContain("web app is not built");
  }, 60_000);
});
