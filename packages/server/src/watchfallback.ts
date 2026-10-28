/**
 * A chokidar watcher that keeps working when the operating system runs out of
 * file watches. On Linux every watched folder takes one inotify watch from a
 * per-user budget (`fs.inotify.max_user_watches`) shared with every other
 * program the user runs; an editor watching a large home folder can take it
 * all, and then chokidar reports `ENOSPC` and silently stops seeing changes.
 * macOS reports `EMFILE` when it runs out of file handles the same way. On
 * either, the watcher is replaced by a polling one over the same tree, which
 * needs no watch handles, and one line on stderr says so.
 */
import { EventEmitter } from "node:events";
import { watch as chokidarWatch, type FSWatcher, type FSWatcherEventMap } from "chokidar";
import type { TreeWatchOptions } from "./treewatch.js";

/** How often a polling watcher stats the watched files. */
export const POLL_MS = 1000;

/** The errors that mean the operating system has no more file watches to give. */
const OUT_OF_WATCHES = new Set(["ENOSPC", "EMFILE", "ENFILE"]);

const FORWARDED = ["add", "addDir", "change", "unlink", "unlinkDir", "all", "ready", "raw"] as const;

/** Whether an error means the operating system has run out of file watches. */
export function outOfWatches(error: unknown): boolean {
  return OUT_OF_WATCHES.has((error as { code?: string } | null)?.code ?? "");
}

/** chokidar over a tree, switched to polling the first time the operating system runs out of watches. */
export class FallbackWatcher extends EventEmitter<FSWatcherEventMap> {
  private inner: FSWatcher;
  private polling = false;

  constructor(
    private readonly dir: string,
    private readonly options: TreeWatchOptions,
    private readonly create: (dir: string, options: TreeWatchOptions & { usePolling?: boolean; interval?: number; binaryInterval?: number }) => FSWatcher = chokidarWatch,
  ) {
    super();
    this.inner = this.attach(create(dir, options));
  }

  /** Whether the watcher has switched to polling. */
  get isPolling(): boolean {
    return this.polling;
  }

  async close(): Promise<void> {
    await this.inner.close();
  }

  private attach(watcher: FSWatcher): FSWatcher {
    for (const event of FORWARDED) watcher.on(event, (...args: unknown[]) => (this.emit as (e: string, ...a: unknown[]) => boolean)(event, ...args));
    watcher.on("error", (error) => void this.failed(watcher, error));
    return watcher;
  }

  private async failed(watcher: FSWatcher, error: unknown): Promise<void> {
    if (this.polling || watcher !== this.inner || !outOfWatches(error)) {
      if (this.listenerCount("error")) this.emit("error", error as Error);
      return;
    }
    this.polling = true;
    process.stderr.write(`folio: the system has no file watches left (${(error as { code: string }).code}); watching ${this.dir} by polling every ${POLL_MS / 1000} s\n`);
    await watcher.close();
    this.inner = this.attach(this.create(this.dir, { ...this.options, usePolling: true, interval: POLL_MS, binaryInterval: POLL_MS }));
  }
}
