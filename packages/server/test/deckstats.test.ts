import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as tick } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { FolioApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { DeckStore } from "../src/deckstore.js";
import { DeckStatsCache, type DeckStats } from "../src/deckstats.js";
import { buildRouter } from "../src/server.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A stand-in deck: the cache reads only its token and folder. */
const fakeStore = (token: string, dir: string) => ({ token, dir }) as unknown as DeckStore;

/** A cache whose counts say how many times each deck was computed, on a clock the test moves. */
function counting(maxAgeMs = 1000) {
  const calls = new Map<string, number>();
  let now = 0;
  const cache = new DeckStatsCache(async (store): Promise<DeckStats> => {
    const n = (calls.get(store.token) ?? 0) + 1;
    calls.set(store.token, n);
    return { slides: n, openComments: 0, warnings: { error: 0, warning: 0, note: 0 } };
  }, maxAgeMs, () => now);
  return { cache, calls, advance: (ms: number) => void (now += ms) };
}

describe("deck stats cache", () => {
  const a = fakeStore("aaaaaaaa", join("ws", "decks", "a"));
  const b = fakeStore("bbbbbbbb", join("ws", "decks", "b"));

  it("computes each deck once and serves it from memory after", async () => {
    const { cache, calls } = counting();
    await cache.statsOf([a, b]);
    const again = await cache.statsOf([a, b]);
    expect([calls.get(a.token), calls.get(b.token), again.get(a.token)?.slides]).toEqual([1, 1, 1]);
  });

  it("computes a deck again after it is invalidated, by token, by a path inside it, or all at once", async () => {
    const { cache, calls } = counting();
    await cache.statsOf([a, b]);
    cache.invalidate(a.token);
    await cache.statsOf([a, b]);
    expect([calls.get(a.token), calls.get(b.token)]).toEqual([2, 1]);
    cache.invalidatePath(join(b.dir, "fig", "plot.png"), [a, b]);
    cache.invalidatePath(join("ws", "decks", "bb", "x.json"), [a, b]);
    await cache.statsOf([a, b]);
    expect([calls.get(a.token), calls.get(b.token)]).toEqual([2, 2]);
    cache.invalidateAll();
    await cache.statsOf([a, b]);
    expect([calls.get(a.token), calls.get(b.token)]).toEqual([3, 3]);
  });

  it("computes a remounted deck again under the same token", async () => {
    const { cache, calls } = counting();
    await cache.statsOf([a]);
    await cache.statsOf([fakeStore(a.token, join("ws", "decks", "folder", "a"))]);
    expect(calls.get(a.token)).toBe(2);
  });

  it("joins a computation under way, and does not keep a row invalidated while it was computed", async () => {
    const { cache, calls } = counting();
    const [one, two] = await Promise.all([cache.statsOf([a]), (cache.invalidate(a.token), cache.statsOf([a]))]);
    expect([calls.get(a.token), one.get(a.token)?.slides, two.get(a.token)?.slides]).toEqual([1, 1, 1]);
    await cache.statsOf([a]);
    expect(calls.get(a.token)).toBe(2);
  });

  it("serves an old row at once and refreshes it in the background", async () => {
    const { cache, calls, advance } = counting(1000);
    await cache.statsOf([a]);
    advance(1001);
    const stale = await cache.statsOf([a]);
    expect(stale.get(a.token)?.slides).toBe(1);
    await tick();
    await tick();
    expect(calls.get(a.token)).toBe(2);
    expect((await cache.statsOf([a])).get(a.token)?.slides).toBe(2);
  });
});

describe("GET /api/decks counts", () => {
  it("carries every count, computed once until the server publishes an event for the deck", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-deckstats-"));
    roots.push(root);
    writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
    const store = DeckStore.create(join(root, "decks", "talk"), "Talk", "plain@1");
    const app = new FolioApp(loadConfig(root));
    let summaries = 0;
    app.deckSummary = () => (summaries++, { openComments: 2, warnings: { error: 0, warning: 1, note: 0 } });
    const router = buildRouter(app, { prefix: "" });
    const server = createServer((req, res) => void router.handle(req, res, new URL(req.url!, "http://x"), new URL(req.url!, "http://x").pathname));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const list = async () => (await (await fetch(`${base}/api/decks`)).json()).decks;
    try {
      expect(await list()).toEqual([expect.objectContaining({ token: store.token, title: "Talk", slides: 0, openComments: 2, warnings: { error: 0, warning: 1, note: 0 } })]);
      await list();
      expect(summaries).toBe(1);
      app.emit(store.token, "comment", {});
      await list();
      expect(summaries).toBe(2);
    } finally {
      server.close();
      await app.close();
    }
  });
});
