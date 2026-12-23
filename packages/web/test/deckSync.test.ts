import { afterEach, describe, expect, it, vi } from "vitest";
import { cacheKey, readCache, writeCache, type ListStore } from "../src/landing/deckCache";
import { applyDeckEvent } from "../src/landing/deckEvents";
import type { DeckRow } from "../src/landing/DeckRows";
import { DeckSync, type DeckList } from "../src/landing/deckSync";
import { startSyncTriggers } from "../src/landing/syncTriggers";

const row = (token: string, title = token, folder: string | null = null): DeckRow => ({ token, title, editedAt: "2026-12-21T06:33:00.000Z", createdAt: "2026-12-01T00:00:00.000Z", openedAt: null, archived: false, folder });
const event = (type: string, data: unknown) => ({ deck: "workspace", seq: 1, type, kind: "event" as const, data });

/** A DeckSync whose reads the test answers by hand. */
function harness() {
  const pending: ((list: DeckList) => void)[] = [];
  const lists: DeckList[] = [];
  const busy: boolean[] = [];
  const sync = new DeckSync({
    read: () => new Promise<DeckList>((resolve) => pending.push(resolve)),
    onList: (l) => lists.push(l),
    onError: () => {},
    onBusy: (b) => busy.push(b),
  });
  const answer = async (decks: DeckRow[]) => (pending.shift()!({ decks, folders: ["alf"] }), await Promise.resolve(), await new Promise((r) => setTimeout(r, 0)));
  return { sync, pending, lists, busy, answer };
}

afterEach(() => vi.useRealTimers());

describe("deck list reads", () => {
  it("keeps one read in flight and drops background asks meanwhile", async () => {
    const h = harness();
    h.sync.refresh();
    h.sync.refresh();
    h.sync.refresh();
    expect(h.pending).toHaveLength(1);
    await h.answer([row("aaaaaaaa")]);
    expect(h.pending).toHaveLength(0);
    expect(h.lists).toEqual([{ decks: [row("aaaaaaaa")], folders: ["alf"] }]);
    expect(h.busy).toEqual([]);
  });

  it("queues a click behind a running read, reads once more, then stops spinning", async () => {
    const h = harness();
    h.sync.refresh();
    h.sync.refresh(true);
    h.sync.refresh(true);
    expect(h.busy).toEqual([true]);
    await h.answer([]);
    expect(h.pending).toHaveLength(1);
    expect(h.busy).toEqual([true]);
    await h.answer([row("aaaaaaaa")]);
    expect(h.pending).toHaveLength(0);
    expect(h.busy).toEqual([true, false]);
  });

  it("replays events that arrive during a read on top of its older answer", async () => {
    const h = harness();
    h.sync.refresh();
    const added = event("deck.added", row("cccccccc", "CO2 arrangement", "alf"));
    const removed = event("deck.removed", { token: "aaaaaaaa" });
    h.sync.note((d) => applyDeckEvent(d, added));
    h.sync.note((d) => applyDeckEvent(d, removed));
    await h.answer([row("aaaaaaaa"), row("bbbbbbbb")]);
    expect(h.lists[0]!.decks.map((d) => d.token)).toEqual(["bbbbbbbb", "cccccccc"]);
    h.sync.refresh();
    await h.answer([row("bbbbbbbb")]);
    expect(h.lists[1]!.decks.map((d) => d.token)).toEqual(["bbbbbbbb"]);
  });

  it("ignores an answer that lands after stop", async () => {
    const h = harness();
    h.sync.refresh();
    h.sync.stop();
    await h.answer([row("aaaaaaaa")]);
    h.sync.refresh();
    expect(h.lists).toEqual([]);
    expect(h.pending).toHaveLength(0);
  });
});

describe("background read triggers", () => {
  /** A document stand-in whose visibility the test sets. */
  const host = (state: string) => Object.assign(new EventTarget(), { visibilityState: state });

  it("reads every 30 s only while visible, and at once when the window comes back", () => {
    vi.useFakeTimers();
    const win = new EventTarget();
    const doc = host("visible");
    const refresh = vi.fn();
    const stop = startSyncTriggers(refresh, win, doc);
    vi.advanceTimersByTime(30_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(90_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(2);
    for (const type of ["focus", "pageshow", "online"]) win.dispatchEvent(new Event(type));
    expect(refresh).toHaveBeenCalledTimes(5);
    stop();
    win.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(5);
  });
});

describe("deck list cache", () => {
  /** An in-memory store. */
  const memory = (): ListStore & { map: Map<string, string> } => {
    const map = new Map<string, string>();
    return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  };

  it("round-trips one server's list under a key holding its origin and root, slimming the rows", () => {
    const store = memory();
    const key = cacheKey("http://127.0.0.1:4320", "/");
    expect(key).toBe("folio-landing-decks:http://127.0.0.1:4320/");
    writeCache(store, key, { decks: [{ ...row("aaaaaaaa", "A", "alf"), slides: 12 } as DeckRow], folders: ["alf"] });
    expect(readCache(store, key)).toEqual({ decks: [row("aaaaaaaa", "A", "alf")], folders: ["alf"] });
    expect(readCache(store, cacheKey("http://127.0.0.1:4321", "/"))).toBeNull();
  });

  it("treats a throwing, missing or malformed store as no cache", () => {
    const throwing: ListStore = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); } };
    expect(() => writeCache(throwing, "k", { decks: [], folders: [] })).not.toThrow();
    expect(readCache(throwing, "k")).toBeNull();
    expect(readCache(null, "k")).toBeNull();
    const store = memory();
    for (const bad of ["{", "null", JSON.stringify({ decks: [{ token: 1 }], folders: [] }), JSON.stringify({ decks: [], folders: [3] })]) {
      store.map.set("k", bad);
      expect(readCache(store, "k")).toBeNull();
    }
  });
});
