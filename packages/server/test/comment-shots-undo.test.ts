/**
 * Comment screenshots are written after the response (fire-and-forget), so the
 * recording that closed at `res.end` never saw the PNGs. The refresh must fold
 * them into the entry that recorded the comment, so an undo removes (and a
 * redo restores) the PNGs with the comment JSON.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { makeSlideSpec, type FolioComment } from "@folio/core";
import { FolioApp } from "../src/app.js";
import { CommentService, type ShotTaker } from "../src/comments/service.js";
import { shotNames, shotsDir } from "../src/comments/store.js";
import { loadConfig } from "../src/config.js";
import { DeckStore } from "../src/deckstore.js";
import { atomicWrite } from "../src/fsutil.js";
import { readUndo, recordUndo, refreshDerivedComment, stepUndo } from "../src/undo.js";
import { finishRecording, newRecording, runRecording } from "../src/write-recording.js";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const roots: string[] = [];
const opened: FolioApp[] = [];

afterEach(async () => {
  for (const app of opened.splice(0)) await app.close();
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function deck() {
  const root = mkdtempSync(join(tmpdir(), "folio-shots-"));
  roots.push(root);
  return DeckStore.create(root, "Undo", "plain@1");
}

/** Run `fn` under one recording and record it as a user write. */
function write(store: DeckStore, fn: () => void, op = "patch") {
  const recording = newRecording([store.dir]);
  runRecording(recording, fn);
  finishRecording(recording);
  recordUndo(store, recording, [op]);
}

/** A screenshot browser stand-in: writes the pair and returns their names. */
const fakeShots: ShotTaker = {
  capture: async (store, comment, tag) => {
    const dir = shotsDir(store, comment.id);
    mkdirSync(dir, { recursive: true });
    const names = shotNames(tag);
    writeFileSync(join(dir, names.slide), `slide${tag}`);
    writeFileSync(join(dir, names.region), `region${tag}`);
    return names;
  },
};

describe("refreshDerivedComment", () => {
  it("folds a comment's post-response screenshot files into its undo entry", async () => {
    const store = deck();
    const comment = join(store.dir, "comments", "c1.json");
    const slidePng = join(store.dir, "comments", "c1", "shot-slide.png");
    const regionPng = join(store.dir, "comments", "c1", "shot-region.png");
    // The request writes the comment (without shots) and is recorded.
    write(store, () => atomicWrite(comment, JSON.stringify({ id: "c1", shots: null })), "comment");
    // The post-response screenshot write lands: PNGs are written directly and
    // the JSON is rewritten with the shot names.
    const before = readFileSync(comment);
    mkdirSync(join(store.dir, "comments", "c1"), { recursive: true });
    writeFileSync(slidePng, "slide png");
    writeFileSync(regionPng, "region png");
    atomicWrite(comment, JSON.stringify({ id: "c1", shots: { slide: "shot-slide.png", region: "shot-region.png" } }));
    refreshDerivedComment(store, comment, before, [
      { path: slidePng, before: null },
      { path: regionPng, before: null },
    ]);
    expect(readUndo(store).undo[0]!.files.map((f) => f.path)).toEqual([
      "comments/c1.json",
      "comments/c1/shot-region.png",
      "comments/c1/shot-slide.png",
    ]);
    // Undo removes the JSON and both screenshots; redo restores all three.
    expect((await stepUndo(store, "undo")).ok).toBe(true);
    expect(existsSync(comment)).toBe(false);
    expect(existsSync(slidePng)).toBe(false);
    expect(existsSync(regionPng)).toBe(false);
    expect((await stepUndo(store, "redo")).ok).toBe(true);
    expect(existsSync(comment)).toBe(true);
    expect(readFileSync(slidePng, "utf8")).toBe("slide png");
    expect(readFileSync(regionPng, "utf8")).toBe("region png");
  });
});

describe("comment screenshots enter the undo entry", () => {
  function setup() {
    const root = mkdtempSync(join(tmpdir(), "folio-shots-"));
    roots.push(root);
    cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
    writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
    const deck = join(root, "decks/talk");
    mkdirSync(join(deck, "slides"), { recursive: true });
    writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "c0ffee00c0ffee00", title: "Talk", template: "nus-icl@2", order: ["s001"] }));
    writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("note-figure", { title: "s001" })));
    const app = new FolioApp(loadConfig(root));
    opened.push(app);
    const comments = new CommentService(app);
    const store = app.workspace.findDeck("talk")!;
    return { app, comments, store };
  }

  it("undoing a sent comment also removes its post-response screenshots", async () => {
    const { comments, store } = setup();
    comments.shots = null; // the request has not shot yet
    // Simulate the request: create writes the comment and is recorded.
    let created!: FolioComment;
    const recording = newRecording([store.dir]);
    runRecording(recording, () => {
      created = comments.create(store, { slide: "s001", region: null, marks: [], text: "fix me" }, "user");
    });
    finishRecording(recording);
    recordUndo(store, recording, ["POST /talk/comments"]);
    const cid = created.id;
    const json = join(store.dir, "comments", `${cid}.json`);
    const slidePng = join(store.dir, "comments", cid, "shot-slide.png");
    const regionPng = join(store.dir, "comments", cid, "shot-region.png");
    expect(readUndo(store).undo[0]!.files.map((f) => f.path)).toEqual([`comments/${cid}.json`]);
    // The response has been sent; the fire-and-forget screenshot write lands now.
    comments.shots = fakeShots;
    await comments.attachShots(store, cid, 0);
    expect(readUndo(store).undo[0]!.files.map((f) => f.path)).toEqual([
      `comments/${cid}.json`,
      `comments/${cid}/shot-region.png`,
      `comments/${cid}/shot-slide.png`,
    ]);
    expect((await stepUndo(store, "undo")).ok).toBe(true);
    expect(existsSync(json)).toBe(false);
    expect(existsSync(slidePng)).toBe(false);
    expect(existsSync(regionPng)).toBe(false);
    expect((await stepUndo(store, "redo")).ok).toBe(true);
    expect(existsSync(json)).toBe(true);
    expect(readFileSync(slidePng, "utf8")).toBe("slide");
    expect(readFileSync(regionPng, "utf8")).toBe("region");
  });
});
