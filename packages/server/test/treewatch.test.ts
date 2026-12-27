import { chmodSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync, type FSWatcher } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GONE_MS, RecursiveWatcher, reconcileStamps, stampOf, startRestat, watchTree } from "../src/treewatch.js";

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
    const stop = startRestat(() => reconcileStamps(known, (p) => reported.push(p)), () => false, 20);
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
    const stop = startRestat(() => reconcileStamps(known, (p) => reported.push(p)), () => false, 20);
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
    const stop = startRestat(() => reconcileStamps(known, (p) => reported.push(p)), () => pending, 20);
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
    const stop = startRestat(() => reconcileStamps(known, (p) => reported.push(p)), () => false, 20);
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

  /** A watcher that compares every 20 ms, with what it reported; `deaf` closes its native watch, as if the OS dropped every event. */
  async function watching(root: string, deaf: boolean) {
    const watcher = new RecursiveWatcher(root, { ignoreInitial: true, depth: 3, ignored: (p) => p.endsWith(".tmp") }, 20);
    const seen: string[] = [];
    watcher.on("all", (event, path) => seen.push(`${event} ${path.slice(root.length + 1).replaceAll("\\", "/")}`));
    await new Promise<void>((r) => watcher.once("ready", () => r()));
    if (deaf) (watcher as unknown as { native: FSWatcher }).native.close();
    return { watcher, seen };
  }

  it("reports a new folder, what is in it, and its move, when every raw event was dropped", async () => {
    const root = dir();
    const { watcher, seen } = await watching(root, true);
    try {
      mkdirSync(join(root, "talk/slides"), { recursive: true });
      writeFileSync(join(root, "talk/deck.json"), "{}");
      writeFileSync(join(root, "talk/deck.json.tmp"), "{}");
      await until("the folder", () => seen.includes("add talk/deck.json"));
      expect([...seen].sort()).toEqual(["add talk/deck.json", "addDir talk", "addDir talk/slides"]);
      seen.length = 0;
      renameSync(join(root, "talk"), join(root, "moved"));
      await until("the move", () => seen.includes("unlinkDir talk"));
      expect([...seen].sort()).toEqual(["add moved/deck.json", "addDir moved", "addDir moved/slides", "unlink talk/deck.json", "unlinkDir talk", "unlinkDir talk/slides"]);
    } finally {
      await watcher.close();
    }
  });

  it("reports nothing for a file that is absent for less than GONE_MS", async () => {
    const root = dir();
    const file = join(root, "s001.json");
    writeFileSync(file, "{}");
    const { watcher, seen } = await watching(root, true);
    try {
      renameSync(file, `${file}.tmp`);
      await sleep(GONE_MS / 3);
      renameSync(`${file}.tmp`, file);
      await sleep(GONE_MS + 100);
      expect(seen).toEqual([]);
    } finally {
      await watcher.close();
    }
  });

  it("starts watching a root made after it", async () => {
    const root = join(dir(), "templates");
    const watcher = new RecursiveWatcher(root, { ignoreInitial: true, depth: 3, ignored: () => false }, 20);
    const added: string[] = [];
    watcher.on("add", (path) => added.push(path));
    try {
      mkdirSync(root);
      writeFileSync(join(root, "pack.json"), "{}");
      await until("the file", () => added.length > 0);
      expect(added).toEqual([join(root, "pack.json")]);
      expect((watcher as unknown as { native?: FSWatcher }).native).toBeDefined();
    } finally {
      await watcher.close();
    }
  });

  it.skipIf(process.platform === "win32")("follows a linked folder, and keeps what it knows below a folder it cannot read", async () => {
    const root = dir();
    const target = dir();
    symlinkSync(target, join(root, "linked"));
    mkdirSync(join(root, "locked"));
    writeFileSync(join(root, "locked/deck.json"), "{}");
    const { watcher, seen } = await watching(root, false);
    try {
      chmodSync(join(root, "locked"), 0o311);
      writeFileSync(join(target, "deck.json"), "{}");
      await until("the linked file", () => seen.length > 0);
      await sleep(GONE_MS + 100);
      expect(seen).toEqual(["add linked/deck.json"]);
    } finally {
      chmodSync(join(root, "locked"), 0o755);
      await watcher.close();
    }
  });
});

describe("watchTree", () => {
  it("reports a folder made in one tree while new folders are being taken up in another", async () => {
    const decks = dir();
    const templates = dir();
    const options = { ignoreInitial: true as const, depth: 4, ignored: () => false };
    const watchers = [watchTree(decks, options), watchTree(templates, options)];
    const seen: string[] = [];
    watchers[0]!.on("addDir", (path) => seen.push(path));
    watchers[1]!.on("addDir", (path) => {
      const pack = relative(templates, path);
      if (!pack.includes(sep)) mkdirSync(join(decks, pack));
    });
    try {
      await Promise.all(watchers.map((w) => new Promise<void>((r) => w.once("ready", () => r()))));
      for (let i = 0; i < 10; i++) {
        await sleep(200);
        for (const part of ["fonts/sans/bold", "images/marks", "hooks/line-plot"]) mkdirSync(join(templates, `p${i}`, part), { recursive: true });
        await until(`the folder p${i}`, () => seen.includes(join(decks, `p${i}`)));
      }
    } finally {
      await Promise.all(watchers.map((w) => w.close()));
    }
  }, 40_000);
});
