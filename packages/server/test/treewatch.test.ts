import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RecursiveWatcher, reconcileStamps, stampOf, startRestat } from "../src/treewatch.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Poll until a condition holds, or fail after four seconds. */
async function until(what: string, ok: () => boolean): Promise<void> {
  const end = Date.now() + 4000;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(25);
  }
}

function dir() {
  const root = mkdtempSync(join(tmpdir(), "folio-treewatch-"));
  roots.push(root);
  return root;
}

describe("stampOf", () => {
  it("is null for a folder, undefined when missing, and mtime:size for a file", () => {
    const root = dir();
    mkdirSync(join(root, "sub"));
    writeFileSync(join(root, "fig.png"), "x");
    expect(stampOf(join(root, "sub"))).toBe(null);
    expect(stampOf(join(root, "gone"))).toBe(undefined);
    expect(stampOf(join(root, "fig.png"))).toMatch(/^\d+\.?\d*:\d+$/);
  });
});

describe("reconcileStamps", () => {
  it("reports a figure overwritten in place whose change event was dropped", async () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "one");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    await sleep(5);
    writeFileSync(file, "two");
    const reported: string[] = [];
    reconcileStamps(known, (p) => reported.push(p));
    expect(reported).toEqual([file]);
    expect(known.get(file)).toBe(stampOf(file));
  });

  it("reports each changed file once and nothing on a second pass", async () => {
    const root = dir();
    const a = join(root, "a.png");
    const b = join(root, "b.png");
    writeFileSync(a, "one");
    writeFileSync(b, "one");
    const known: Map<string, string | null> = new Map([[a, stampOf(a)!], [b, stampOf(b)!]]);
    await sleep(5);
    writeFileSync(a, "two");
    writeFileSync(b, "two");
    const reported: string[] = [];
    reconcileStamps(known, (p) => reported.push(p));
    reconcileStamps(known, (p) => reported.push(p));
    expect(reported.sort()).toEqual([a, b].sort());
  });

  it("leaves a file deleted while its event was dropped to raw events", () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "x");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    rmSync(file);
    const reported: string[] = [];
    reconcileStamps(known, (p) => reported.push(p));
    expect(reported).toEqual([]);
    expect(known.has(file)).toBe(true);
  });

  it("skips folders and files whose stamp has not moved", () => {
    const root = dir();
    mkdirSync(join(root, "sub"));
    const file = join(root, "fig.png");
    writeFileSync(file, "x");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!], [join(root, "sub"), null]]);
    const reported: string[] = [];
    reconcileStamps(known, (p) => reported.push(p));
    expect(reported).toEqual([]);
    expect(known.size).toBe(2);
  });
});

describe("startRestat", () => {
  it("re-stats known files on the interval and reports one whose stamp moved", async () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "one");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    await sleep(5);
    writeFileSync(file, "two!"); // a different size, so the stamp moves even on a coarse clock
    const reported: string[] = [];
    const stop = startRestat(known, (p) => reported.push(p), () => false, 20);
    try {
      await until("the re-stat", () => reported.length > 0);
      expect(reported).toEqual([file]);
      expect(known.get(file)).toBe(stampOf(file));
    } finally {
      stop();
    }
  });

  it("stops re-statting once its stop function is called", async () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "one");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    const reported: string[] = [];
    const stop = startRestat(known, (p) => reported.push(p), () => false, 20);
    stop();
    await sleep(5);
    writeFileSync(file, "two!");
    await sleep(60);
    expect(reported).toEqual([]);
  });

  it("skips its pass while a burst reconcile is pending", async () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "one");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    await sleep(5);
    writeFileSync(file, "two!");
    const reported: string[] = [];
    let pending = true;
    const stop = startRestat(known, (p) => reported.push(p), () => pending, 20);
    try {
      await sleep(60); // several intervals pass while a reconcile is pending
      expect(reported).toEqual([]);
      pending = false;
      await until("the re-stat", () => reported.length > 0);
      expect(reported).toEqual([file]);
    } finally {
      stop();
    }
  });

  it("never forgets a file that went missing", async () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "one");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    rmSync(file);
    const reported: string[] = [];
    const stop = startRestat(known, (p) => reported.push(p), () => false, 20);
    try {
      await sleep(60);
      expect(reported).toEqual([]);
      expect(known.has(file)).toBe(true);
    } finally {
      stop();
    }
  });
});

describe("RecursiveWatcher", () => {
  it("reports a nested figure overwritten in place and closes cleanly", async () => {
    const root = dir();
    mkdirSync(join(root, "figures"));
    const file = join(root, "figures", "fig.png");
    writeFileSync(file, "one");
    const watcher = new RecursiveWatcher(root, { ignoreInitial: true, depth: 3, ignored: () => false }, 20);
    const changes: string[] = [];
    watcher.on("change", (p) => changes.push(p));
    try {
      await new Promise<void>((r) => watcher.once("ready", () => r()));
      await sleep(5);
      writeFileSync(file, "two!");
      await until("the change", () => changes.length > 0);
      expect(changes).toEqual([file]);
    } finally {
      await watcher.close();
    }
  });
});
