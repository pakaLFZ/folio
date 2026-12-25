import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { SlideSpec } from "@folio/core";
import type { DeckState } from "../src/editor/deckState";

let DeckStore: typeof import("../src/editor/deckState").DeckStore;
let { inStep, picturesOf, StateSync } = {} as typeof import("../src/editor/stateSync");
// The suite shares modules between files, and another file stands in for the api: take fresh ones.
beforeAll(async () => {
  vi.resetModules();
  vi.doUnmock("../src/api");
  ({ DeckStore } = await import("../src/editor/deckState"));
  ({ inStep, picturesOf, StateSync } = await import("../src/editor/stateSync"));
});

const spec = (title: string, fig?: string): SlideSpec => ({ root: "s", elements: { s: { type: "figure", props: { title, ...(fig ? { "fig:a": fig } : {}) }, children: [] } } });
const entry = (id: string, rev: string) => ({ id, rev, layout: "figure", title: "", error: null });
const state = (slides: Record<string, [string, SlideSpec]>): DeckState => ({ token: "aaaaaaaa", title: "T", current: Object.keys(slides)[0], manifest: Object.entries(slides).map(([id, [rev]]) => entry(id, rev)), slides: Object.fromEntries(Object.entries(slides).map(([id, [rev, s]]) => [id, { id, rev, spec: s, error: null }])) }) as unknown as DeckState;
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

/** A server the test changes by hand, answering what the page asks. */
function server(deck: Record<string, [string, SlideSpec]>, tags: Record<string, string> = {}) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    asked.push(url);
    if (url.endsWith("/manifest")) return json({ title: "T", slides: Object.entries(deck).map(([id, [rev]]) => entry(id, rev)) });
    const file = /files\/(.+)$/.exec(url)?.[1];
    if (file) return (init?.headers as Record<string, string>)["if-none-match"] === tags[file] ? new Response(null, { status: 304 }) : new Response("x", { headers: { etag: tags[file]! } });
    const id = url.split("/").pop()!;
    return json({ id, rev: deck[id]![0], spec: deck[id]![1], error: null });
  });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());
// The real api modules read here must not stand in another file's way.
afterAll(() => void vi.resetModules());

describe("the deck's constant correction", () => {
  it("moves to a slide, an order and a new slide no message told of", async () => {
    const deck: Record<string, [string, SlideSpec]> = { s1: ["a", spec("One")], s2: ["b", spec("Two")] };
    const store = new DeckStore(state(deck));
    server(deck);
    deck.s1 = ["a2", spec("One again")];
    const { s1, s2 } = deck as { s1: [string, SlideSpec]; s2: [string, SlideSpec] };
    for (const k of Object.keys(deck)) delete deck[k];
    Object.assign(deck, { s2, s3: ["c", spec("New")], s1 });
    await new StateSync(store, () => []).step();
    await vi.waitFor(() => expect(store.get().slides.s1!.rev).toBe("a2"));
    expect(store.get().manifest.map((m) => m.id)).toEqual(["s2", "s3", "s1"]);
  });

  it("asks for nothing more when in step", async () => {
    const deck: Record<string, [string, SlideSpec]> = { s1: ["a", spec("One")] };
    const store = new DeckStore(state(deck));
    const before = store.get();
    const asked = server(deck);
    await new StateSync(store, () => []).step();
    expect([asked.length, store.get() === before, inStep(before, { title: "T", slides: before.manifest })]).toEqual([1, true, true]);
  });

  it("redraws a picture whose validator moved, once, and not one the stream told of", async () => {
    const deck: Record<string, [string, SlideSpec]> = { s1: ["a", spec("One", "fig/x.png")] };
    const tags = { "fig/x.png": '"1"' };
    const store = new DeckStore(state(deck));
    server(deck, tags);
    const sync = new StateSync(store, () => ["s1"]);
    const twice = async () => (await sync.step(), await sync.step());
    await twice();
    expect(store.get().files).toBeUndefined();
    tags["fig/x.png"] = '"2"';
    await twice();
    const drawn = store.get().files!["fig/x.png"];
    expect(drawn).toBeTruthy();
    await twice();
    expect(store.get().files!["fig/x.png"]).toBe(drawn);
    tags["fig/x.png"] = '"3"';
    store.apply({ deck: "aaaaaaaa", seq: 1, type: "file", kind: "event", data: { path: "fig/x.png", v: "told" } });
    await twice();
    expect(store.get().files!["fig/x.png"]).toBe("told");
  });

  it("reads a slide again that changed while it was being read", async () => {
    const deck: Record<string, [string, SlideSpec]> = { s1: ["a", spec("One")] };
    const store = new DeckStore(state(deck));
    let reads = 0;
    vi.stubGlobal("fetch", async () => json({ id: "s1", rev: ++reads === 1 ? "b" : "c", spec: spec(`read ${reads}`), error: null }));
    store.set((s) => ({ ...s, manifest: [entry("s1", "b")] }));
    const reading = store.ensure("s1");
    store.set((s) => ({ ...s, manifest: [entry("s1", "c")] }));
    await reading;
    expect([store.get().slides.s1!.rev, reads]).toEqual(["c", 2]);
  });

  it("names only the deck's own pictures", () => {
    const s = state({ s1: ["a", { root: "s", elements: { s: { type: "figure", props: { a: "fig/x.png", b: "../y.png", c: "https://e.org/z.png", d: "/abs/w.png", e: "notes.txt" }, children: [] } } }] });
    expect(picturesOf(s, "s1")).toEqual(["fig/x.png"]);
  });
});
