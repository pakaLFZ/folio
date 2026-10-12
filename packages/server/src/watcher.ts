/**
 * File watchers. A deck's watcher starts with its first browser subscriber and
 * stops when the deck has been unwatched for a while; edits from any writer
 * (CLI, editor, a text editor) become `slide` events with a small patch.
 */
import { watch, type FSWatcher } from "chokidar";
import { basename, dirname } from "node:path";

export const IDLE_STOP_MS = 60_000;

export interface DeckWatchHandlers {
  slideChanged: (id: string) => void;
  deckChanged: () => void;
  otherChanged: (path: string) => void;
}

/**
 * Watch one deck folder.
 *
 * @param dir - the deck folder.
 * @param handlers - called with a slide id for `slides/<id>.json`, for
 *   `deck.json`, and with the path for anything else (comments, figures).
 * @returns the watcher; close it to stop.
 */
export function watchDeck(dir: string, handlers: DeckWatchHandlers): FSWatcher {
  const watcher = watch(dir, {
    ignoreInitial: true,
    depth: 3,
    ignored: (path) => /\/\.(folio|shots)(\/|$)|\.tmp$|\/node_modules\//.test(path) || /\/slides\/\.archive\//.test(path),
    awaitWriteFinish: false,
  });
  const route = (path: string) => {
    if (basename(path) === "deck.json" && dirname(path) === dir) handlers.deckChanged();
    else if (dirname(path).endsWith("/slides") && path.endsWith(".json")) handlers.slideChanged(basename(path, ".json"));
    else handlers.otherChanged(path);
  };
  watcher.on("add", route).on("change", route).on("unlink", route);
  return watcher;
}

export class LazyWatchers {
  private readonly active = new Map<string, FSWatcher>();
  private readonly stopTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly start: (token: string) => FSWatcher | null) {}

  /**
   * Follow a deck's interest: start its watcher, or schedule its stop.
   *
   * @param token - the deck token.
   * @param watching - whether any browser now subscribes to it.
   */
  interest(token: string, watching: boolean): void {
    const timer = this.stopTimers.get(token);
    if (timer) clearTimeout(timer);
    this.stopTimers.delete(token);
    if (watching) {
      if (!this.active.has(token)) {
        const w = this.start(token);
        if (w) this.active.set(token, w);
      }
      return;
    }
    const stop = setTimeout(() => this.stop(token), IDLE_STOP_MS);
    stop.unref();
    this.stopTimers.set(token, stop);
  }

  /** Whether a deck currently has a watcher. */
  isActive(token: string): boolean {
    return this.active.has(token);
  }

  private stop(token: string): void {
    void this.active.get(token)?.close();
    this.active.delete(token);
    this.stopTimers.delete(token);
  }

  /** Close every watcher. */
  async closeAll(): Promise<void> {
    for (const t of this.stopTimers.values()) clearTimeout(t);
    await Promise.all([...this.active.values()].map((w) => w.close()));
    this.active.clear();
  }
}
