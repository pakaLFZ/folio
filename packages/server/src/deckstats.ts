/**
 * The counts `GET /api/decks` carries per deck (slides, open comments,
 * warnings), kept in memory and computed again only for a deck that changed
 * (spec/live/deck-open.md). Computing them re-runs every slide's warnings,
 * which took seconds over a large workspace and blocked every other request.
 */
import { sep } from "node:path";
import { setImmediate as yieldTurn } from "node:timers/promises";
import type { DeckStore } from "./deckstore.js";

/** The counted part of a deck's row. */
export interface DeckStats {
  slides: number;
  openComments: number;
  warnings: { error: number; warning: number; note: number };
}

/** How long a row is served before it is computed again in the background, for changes no watcher sees. */
export const STATS_MAX_AGE_MS = 10 * 60_000;

interface Entry {
  store: DeckStore;
  stats: DeckStats;
  at: number;
}

export class DeckStatsCache {
  private readonly entries = new Map<string, Entry>();
  private readonly computing = new Map<DeckStore, Promise<Entry>>();
  private readonly refreshing = new Set<string>();
  /** Decks invalidated while being computed, and the count of whole-cache invalidations, so a stale result is not kept. */
  private readonly dropped = new Set<string>();
  private generation = 0;

  /**
   * @param compute - the counts of one deck, read from disk; it should yield
   *   to the event loop between slides so other requests are served meanwhile.
   * @param maxAgeMs - age after which a row is refreshed in the background.
   * @param now - the clock, replaceable in tests.
   */
  constructor(
    private readonly compute: (store: DeckStore) => Promise<DeckStats>,
    private readonly maxAgeMs = STATS_MAX_AGE_MS,
    private readonly now: () => number = Date.now,
  ) {}

  /** Forget one deck's row; the next read computes it again, and a computation under way is not kept. */
  invalidate(token: string): void {
    this.entries.delete(token);
    for (const store of this.computing.keys()) if (store.token === token) this.dropped.add(token);
  }

  /** Forget every row (the packs were reloaded). */
  invalidateAll(): void {
    this.entries.clear();
    this.generation += 1;
  }

  /**
   * Forget the row of the deck a changed path lies in.
   *
   * @param path - a changed file or folder, OS-native.
   * @param stores - the mounted decks.
   */
  invalidatePath(path: string, stores: Iterable<DeckStore>): void {
    for (const store of stores) if (path === store.dir || path.startsWith(store.dir + sep)) this.invalidate(store.token);
  }

  /**
   * Every deck's counts: cached rows at once, missing ones computed one deck
   * after another (a deck already being computed is joined, not computed
   * twice), rows older than `maxAgeMs` served as they are and refreshed after
   * the reply.
   *
   * @param stores - the decks to count.
   * @returns the counts by deck token.
   */
  async statsOf(stores: DeckStore[]): Promise<Map<string, DeckStats>> {
    const out = new Map<string, DeckStats>();
    const stale: DeckStore[] = [];
    for (const store of stores) {
      let entry = this.current(store);
      if (!entry) entry = await this.fill(store);
      else if (this.now() - entry.at > this.maxAgeMs) stale.push(store);
      out.set(store.token, entry.stats);
    }
    if (stale.length) void this.refresh(stale);
    return out;
  }

  /** The row of a deck, when it was computed for this mount of it. */
  private current(store: DeckStore): Entry | undefined {
    const entry = this.entries.get(store.token);
    return entry && entry.store === store ? entry : undefined;
  }

  /**
   * Compute and keep one deck's row, joining a computation already under way.
   * A row invalidated while it was being computed is returned but not kept.
   */
  private fill(store: DeckStore): Promise<Entry> {
    const running = this.computing.get(store);
    if (running) return running;
    const generation = this.generation;
    const job = this.compute(store)
      .then((stats) => {
        const entry = { store, stats, at: this.now() };
        if (generation === this.generation && !this.dropped.has(store.token)) this.entries.set(store.token, entry);
        return entry;
      })
      .finally(() => (this.computing.delete(store), this.dropped.delete(store.token)));
    this.computing.set(store, job);
    return job;
  }

  /** Compute old rows again, one deck per turn; a deck already refreshing or since changed is skipped. */
  private async refresh(stores: DeckStore[]): Promise<void> {
    for (const store of stores) {
      if (this.refreshing.has(store.token)) continue;
      this.refreshing.add(store.token);
      try {
        await yieldTurn();
        const entry = this.current(store);
        if (entry && this.now() - entry.at > this.maxAgeMs) await this.fill(store);
      } catch {
        this.invalidate(store.token);
      } finally {
        this.refreshing.delete(store.token);
      }
    }
  }
}
