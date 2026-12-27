/**
 * One way to watch a folder tree on every OS. On Linux it is chokidar, switched
 * to polling if the system runs out of file watches (`watchfallback.ts`). On
 * Windows and macOS it is one recursive `fs.watch` on the tree's root, whose raw
 * events are turned into chokidar's: `add`, `addDir`, `change`, `unlink`,
 * `unlinkDir`, each also as `all`, then `ready`. chokidar opens a watch per
 * subfolder, which fails on both:
 *
 * - Windows refuses to rename or remove a folder while a handle inside it is
 *   open, so a deck folder could not be renamed while the server ran.
 * - On macOS libuv serves every folder watch of the process from one FSEvents
 *   stream and replaces that stream whenever a folder watch opens or closes. The
 *   new stream starts from "now", so a change made in the last few milliseconds,
 *   in any watched tree, is never reported. A new folder made chokidar open
 *   watches, which lost whatever was written beside it.
 *
 * Raw events can still be lost (another tree's watch opens, the system drops
 * them under load), so the tree is also compared with the disk regularly.
 */
import { EventEmitter } from "node:events";
import { watch as fsWatch, readdirSync, statSync, type FSWatcher as NodeWatcher } from "node:fs";
import { join, sep } from "node:path";
import type { FSWatcherEventMap } from "chokidar";
import { FallbackWatcher, outOfWatches } from "./watchfallback.js";

type EventName = FSWatcherEventMap["all"][0];

/** The options folio's watchers use. */
export interface TreeWatchOptions {
  ignoreInitial: true;
  /** How many levels of subfolders are followed; 0 is the root's own entries. */
  depth: number;
  ignored: (path: string) => boolean;
}

/** How long a burst of raw events must stay quiet before the watched files are re-statted. */
export const RECONCILE_MS = 60;

/**
 * How often a recursive watcher compares its tree with the disk even when no
 * event arrives, so a change whose event was lost is still seen. Cost: the
 * user's workspace is ~1,000 files under `decks/` at depth ≤3 and three
 * watchers cover it, so this is ~3,000 `statSync`/s and a listing of each
 * folder — a cheap scan, and the pass is skipped while a burst reconcile is
 * pending.
 */
export const RESTAT_MS = 1000;

/** How long a path must stay absent from the listings before it is reported gone without a raw event: on Windows an atomic replace leaves it briefly absent. */
export const GONE_MS = 250;

/** What folio's watchers use of a watcher: chokidar's typed events and `close`. */
export interface TreeWatcher {
  on<K extends keyof FSWatcherEventMap>(event: K, listener: (...args: FSWatcherEventMap[K]) => void): TreeWatcher;
  once<K extends keyof FSWatcherEventMap>(event: K, listener: (...args: FSWatcherEventMap[K]) => void): TreeWatcher;
  close(): Promise<void>;
}

/**
 * Watch a folder tree.
 *
 * @param dir - the root folder.
 * @param options - depth, the ignore test, and no events for what exists now.
 * @returns chokidar's watcher (polling once watches run out), or on Windows and macOS the recursive one.
 */
export function watchTree(dir: string, options: TreeWatchOptions): TreeWatcher {
  return process.platform === "win32" || process.platform === "darwin" ? new RecursiveWatcher(dir, options) : new FallbackWatcher(dir, options);
}

/** A recursive `fs.watch` that reports chokidar's events, from what it has seen on disk. */
export class RecursiveWatcher extends EventEmitter<FSWatcherEventMap> {
  /** Every path under the root that is watched: null for a folder, a file's modification time and size. */
  private readonly known = new Map<string, string | null>();
  /** The known paths absent from the last listing, with the time each was first absent. */
  private missingSince = new Map<string, number>();
  private native: NodeWatcher | undefined;
  private warned = false;
  private readonly stopRestat: () => void;
  private reconcileTimer: NodeJS.Timeout | undefined;

  constructor(
    private readonly root: string,
    private readonly options: TreeWatchOptions,
    private readonly restatMs: number = RESTAT_MS,
  ) {
    super();
    this.scan(root, 0, false);
    this.attach();
    this.stopRestat = startRestat(() => this.compare(), () => this.reconcileTimer !== undefined, this.restatMs);
    setImmediate(() => this.emit("ready"));
  }

  async close(): Promise<void> {
    clearTimeout(this.reconcileTimer);
    this.stopRestat();
    this.native?.close();
  }

  /** Open the recursive watch. Without one (no root yet, no watches left) the regular comparison still sees every change, and tries again. */
  private attach(): void {
    try {
      this.native = fsWatch(this.root, { recursive: true }, (_type, name) => name && this.seen(name.toString()));
      this.native.on("error", (error) => this.detached(error));
    } catch (error) {
      this.detached(error);
    }
  }

  private detached(error: unknown): void {
    this.native?.close();
    this.native = undefined;
    if (outOfWatches(error) && !this.warned) {
      this.warned = true;
      process.stderr.write(`folio: the system has no file watches left (${(error as { code: string }).code}); reading ${this.root} every ${this.restatMs / 1000} s\n`);
    }
    if (this.listenerCount("error")) this.emit("error", error as Error);
  }

  /** Compare the tree with the disk once a burst of events settles, so a change whose raw event the OS dropped is still seen. */
  private scheduleReconcile(): void {
    clearTimeout(this.reconcileTimer);
    this.reconcileTimer = setTimeout(() => {
      this.reconcileTimer = undefined;
      this.compare();
    }, RECONCILE_MS);
    this.reconcileTimer.unref();
  }

  /** Report every difference between what is known and what is on disk. */
  private compare(): void {
    if (!this.native) this.attach();
    reconcileStamps(this.known, (path) => this.report("change", path));
    const listed = new Set<string>();
    this.scan(this.root, 0, true, listed);
    const now = Date.now();
    const missing = new Map<string, number>();
    for (const path of this.known.keys()) if (!listed.has(path)) missing.set(path, this.missingSince.get(path) ?? now);
    this.missingSince = missing;
    for (const [path, since] of missing) if (now - since >= GONE_MS && this.known.has(path)) this.forget(path);
  }

  /** Whether a path below the root, given relative to it, is too deep or under an ignored folder. */
  private skipped(rel: string): boolean {
    const parts = rel.split(sep);
    if (parts.length - 1 > this.options.depth) return true;
    return parts.some((_, i) => this.options.ignored(join(this.root, ...parts.slice(0, i + 1))));
  }

  /**
   * Record a folder's entries that are not known yet, at `level` below the
   * root, and below them to the watched depth. A linked folder is followed.
   *
   * @param announce - report each new entry.
   * @param listed - collects every path found; what is known below a folder that cannot be read counts as found.
   */
  private scan(dir: string, level: number, announce: boolean, listed?: Set<string>): void {
    if (level > this.options.depth) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      if (listed) for (const path of this.known.keys()) if (path.startsWith(dir + sep)) listed.add(path);
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (this.options.ignored(path)) continue;
      const was = this.known.get(path);
      const folder = entry.isDirectory() || (entry.isSymbolicLink() && stampOf(path) === null);
      if (was !== undefined && (was === null) !== folder) this.forget(path);
      if (!this.known.has(path)) {
        this.known.set(path, folder ? null : stampOf(path) ?? "");
        if (announce) this.report(folder ? "addDir" : "add", path);
      }
      listed?.add(path);
      if (folder) this.scan(path, level + 1, announce, listed);
    }
  }

  /** One raw event: compare the path on disk with what was known and report the difference, as chokidar would. */
  private seen(rel: string): void {
    if (this.skipped(rel)) return;
    this.scheduleReconcile();
    const path = join(this.root, rel);
    const now = stampOf(path);
    const was = this.known.get(path);
    if (was !== undefined && (now === undefined || (was === null) !== (now === null))) this.forget(path);
    if (now === undefined) return;
    if (now !== null) {
      const before = this.known.get(path);
      this.known.set(path, now);
      if (before !== now) this.report(before === undefined ? "add" : "change", path);
    } else if (!this.known.has(path)) {
      this.known.set(path, null);
      this.report("addDir", path);
      this.scan(path, rel.split(sep).length, true);
    }
  }

  /** A path went away: report it, and everything known below it first. */
  private forget(path: string): void {
    for (const [p, stamp] of [...this.known]) if (p.startsWith(path + sep)) (this.known.delete(p), this.report(stamp === null ? "unlinkDir" : "unlink", p));
    const stamp = this.known.get(path);
    this.known.delete(path);
    this.report(stamp === null ? "unlinkDir" : "unlink", path);
  }

  private report(event: EventName, path: string): void {
    this.emit(event, path);
    this.emit("all", event, path);
  }
}

/**
 * Re-stat every file a recursive watcher has seen and report those whose
 * modification stamp moved while their own raw event was dropped by the
 * operating system under load. One pass is enough: a second pass reports
 * nothing until a file changes again. Folders are skipped, and a file that
 * has gone is left alone: a raw event or a lasting absence from the listing
 * (`GONE_MS`) removes it, because on Windows an atomic replace leaves the path
 * briefly absent and a re-stat hitting that window must not drop the slide
 * from the rail.
 */
export function reconcileStamps(
  known: Map<string, string | null>,
  report: (path: string) => void,
): void {
  for (const [path, stamp] of [...known]) {
    if (stamp === null || !known.has(path)) continue;
    const now = stampOf(path);
    if (now === undefined || now === null) continue;
    if (now !== stamp) {
      known.set(path, now);
      report(path);
    }
  }
}

/**
 * Start the event-independent comparison: run `pass` every `intervalMs`, so a
 * single quiet change whose raw event the operating system dropped is still
 * seen within one interval. A pass is skipped while `pending()` says a burst
 * reconcile is about to run, so the two never double the stat cost. Returns
 * the stop function; the timer does not keep the process alive.
 */
export function startRestat(pass: () => void, pending: () => boolean, intervalMs: number = RESTAT_MS): () => void {
  const timer = setInterval(() => {
    if (!pending()) pass();
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}

/** A path's state: null for a folder, a file's modification time and size, undefined when it is not there (also while Windows deletes it). */
export function stampOf(path: string): string | null | undefined {
  try {
    const stats = statSync(path, { throwIfNoEntry: false });
    return stats === undefined ? undefined : stats.isDirectory() ? null : `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return undefined;
  }
}
