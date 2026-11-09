import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { deckToken, makeSlideSpec, type FolioComment } from "@folio/core";
import { FolioApp } from "../src/app.js";
import { CommentService } from "../src/comments/service.js";
import { foreignComments, listComments, readComment } from "../src/comments/store.js";
import { loadConfig } from "../src/config.js";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const opened: FolioApp[] = [];
const roots: string[] = [];
const ORIGINAL_ID = "c0ffee00c0ffee00";
const COPY_ID = "beef0000beef0000";

afterEach(async () => {
  for (const app of opened.splice(0)) await app.close();
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** A comment file of the deck with that token, in the state the user's workspace held. */
function commentJson(id: string, deck: string, status: FolioComment["status"]): string {
  const at = "2026-11-10T00:00:00.000Z";
  return JSON.stringify({
    id, deck, slide: "s001", slideRev: "r", region: [0, 0, 960, 540], marks: [], components: [], shots: null,
    thread: [{ author: "user", at, text: "fix it", slideRev: "r" }, { author: "agent", at, text: "done", slideRev: "r" }],
    status, assignee: null, followers: ["user"], createdAt: at, updatedAt: at,
  });
}

/** A workspace with deck `talk` holding one answered comment, and `talk-copy` copied from its folder with a new id. */
function setup() {
  const root = mkdtempSync(join(tmpdir(), "folio-copied-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  mkdirSync(join(deck, "comments"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: ORIGINAL_ID, title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "s001" })));
  writeFileSync(join(deck, "comments/cm1.json"), commentJson("cm1", deckToken(ORIGINAL_ID), "answered"));
  const copy = join(root, "decks/talk-copy");
  cpSync(deck, copy, { recursive: true });
  writeFileSync(join(copy, "deck.json"), JSON.stringify({ id: COPY_ID, title: "Talk copy", template: "nus-icl@2", order: ["s001"] }));
  const app = new FolioApp(loadConfig(root));
  opened.push(app);
  const events: { type: string; comment?: FolioComment }[] = [];
  app.listen((_token, type, data) => void events.push({ type, comment: (data as { comment?: FolioComment }).comment }));
  return { app, comments: new CommentService(app), original: app.workspace.findDeck("talk")!, copy: app.workspace.findDeck("talk-copy")!, events };
}

describe("a deck copied by copying its folder", () => {
  it("does not take the original's comments as its own", () => {
    const { original, copy } = setup();
    expect(listComments(copy, true)).toEqual([]);
    expect(readComment(copy, "cm1")).toBeNull();
    expect([...foreignComments(copy)]).toEqual([[original.token, 1]]);
    expect(listComments(original, true).map((c) => c.id)).toEqual(["cm1"]);
    expect(foreignComments(original).size).toBe(0);
  });

  it("refuses to act on a carried comment through the copy", () => {
    const { comments, copy } = setup();
    expect(() => comments.reply(copy, "cm1", "agent", "hello")).toThrow(/no comment cm1/);
  });
});

describe("a comment file moved into the archive by hand", () => {
  it("reads as resolved, leaves the open list, and an open editor hears of it", () => {
    const { app, original, events } = setup();
    const day = join(original.dir, "comments/.archive/2026-11-10");
    mkdirSync(day, { recursive: true });
    renameSync(join(original.dir, "comments/cm1.json"), join(day, "cm1.json"));
    expect(readComment(original, "cm1")?.status).toBe("resolved");
    expect(listComments(original)).toEqual([]);
    expect(listComments(original, true).map((c) => c.status)).toEqual(["resolved"]);
    app.emit(original.token, "file", { path: "comments/cm1.json", v: null });
    expect(events.filter((e) => e.type === "comment").map((e) => [e.comment?.id, e.comment?.status])).toEqual([["cm1", "resolved"]]);
  });

  it("still reopens into the live folder with the status the user gives it", () => {
    const { comments, original } = setup();
    const day = join(original.dir, "comments/.archive/2026-11-10");
    mkdirSync(day, { recursive: true });
    renameSync(join(original.dir, "comments/cm1.json"), join(day, "cm1.json"));
    expect(comments.setStatus(original, "cm1", "open", "user").status).toBe("open");
    expect(listComments(original).map((c) => c.status)).toEqual(["open"]);
  });
});
