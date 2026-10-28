import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FSWatcher } from "chokidar";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FallbackWatcher, outOfWatches, POLL_MS } from "../src/watchfallback.js";

const OPTIONS = { ignoreInitial: true as const, depth: 2, ignored: () => false };

function fake(): FSWatcher {
  const w = new EventEmitter() as unknown as FSWatcher & { closed: boolean };
  w.closed = false;
  w.close = async () => void (w.closed = true);
  return w;
}

function made(): { create: (dir: string, options: object) => FSWatcher; calls: { options: Record<string, unknown>; watcher: FSWatcher }[] } {
  const calls: { options: Record<string, unknown>; watcher: FSWatcher }[] = [];
  return { calls, create: (_dir, options) => { const watcher = fake(); calls.push({ options: options as Record<string, unknown>, watcher }); return watcher; } };
}

const enospc = Object.assign(new Error("ENOSPC: System limit for number of file watchers reached"), { code: "ENOSPC" });

describe("FallbackWatcher", () => {
  afterEach(() => vi.restoreAllMocks());

  it("forwards the inner watcher's events", () => {
    const { create, calls } = made();
    const watcher = new FallbackWatcher("/d", OPTIONS, create);
    const seen: string[] = [];
    watcher.on("change", (path) => seen.push(path));
    calls[0]!.watcher.emit("change", "/d/a.json");
    expect(seen).toEqual(["/d/a.json"]);
  });

  it("switches to polling the same tree when the system runs out of watches, and keeps its listeners", async () => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const { create, calls } = made();
    const watcher = new FallbackWatcher("/d", OPTIONS, create);
    const seen: string[] = [];
    watcher.on("add", (path) => seen.push(path));
    calls[0]!.watcher.emit("error", enospc);
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect((calls[0]!.watcher as FSWatcher & { closed: boolean }).closed).toBe(true);
    expect(calls[1]!.options).toMatchObject({ ...OPTIONS, usePolling: true, interval: POLL_MS });
    expect(watcher.isPolling).toBe(true);
    calls[1]!.watcher.emit("add", "/d/b.json");
    expect(seen).toEqual(["/d/b.json"]);
    expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining("polling"));
  });

  it("passes other errors on, and never throws when nobody listens", () => {
    const { create, calls } = made();
    const watcher = new FallbackWatcher("/d", OPTIONS, create);
    expect(() => calls[0]!.watcher.emit("error", Object.assign(new Error("boom"), { code: "EIO" }))).not.toThrow();
    const errors: unknown[] = [];
    watcher.on("error", (e) => errors.push(e));
    calls[0]!.watcher.emit("error", Object.assign(new Error("boom"), { code: "EIO" }));
    expect(errors).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it("names the out-of-watch errors of Linux and macOS", () => {
    expect(["ENOSPC", "EMFILE", "ENFILE"].every((code) => outOfWatches({ code }))).toBe(true);
    expect(outOfWatches({ code: "ENOENT" })).toBe(false);
    expect(outOfWatches(null)).toBe(false);
  });

  it("a polling watcher sees a file written into the tree", async () => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const dir = mkdtempSync(join(tmpdir(), "folio-watchfallback-"));
    try {
      const { watch } = await import("chokidar");
      const watcher = new FallbackWatcher(dir, OPTIONS, (d, o) => watch(d, { ...o, interval: 50, binaryInterval: 50 }));
      await new Promise<void>((resolve) => watcher.once("ready", () => resolve()));
      (watcher as unknown as { failed(w: unknown, e: unknown): Promise<void>; inner: unknown }).failed((watcher as unknown as { inner: unknown }).inner, enospc);
      await vi.waitFor(() => expect(watcher.isPolling).toBe(true));
      await new Promise((resolve) => setTimeout(resolve, 300));
      const added = new Promise<string>((resolve) => watcher.on("add", resolve));
      writeFileSync(join(dir, "s001.json"), "{}");
      expect(await added).toBe(join(dir, "s001.json"));
      await watcher.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);
});
