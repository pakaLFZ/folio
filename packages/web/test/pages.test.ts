import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SlideSpec } from "@folio/core";
import type { DeckState, DeckStore as Store } from "../src/editor/deckState";

let Outbox: typeof import("../src/comments/outbox").Outbox;
let DeckStore: typeof import("../src/editor/deckState").DeckStore;
let pages: typeof import("../src/editor/pages");
let sends: typeof import("../src/editor/pageSends");
beforeAll(async () => {
  vi.resetModules();
  vi.doUnmock("../src/api");
  ({ Outbox } = await import("../src/comments/outbox"));
  ({ DeckStore } = await import("../src/editor/deckState"));
  pages = await import("../src/editor/pages");
  sends = await import("../src/editor/pageSends");
});
afterAll(() => void vi.resetModules());

const spec = (title = ""): SlideSpec => ({ root: "s", elements: { s: { type: "note", props: title ? { title } : {}, children: [] } } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const setTitle = (value: string) => [{ op: "add" as const, path: "/elements/s/props/title", value }];

/** A deck server that can be away, refuse, or take a request and lose the answer. */
function server() {
  const s = { mode: "up" as "up" | "away" | "lost" | "refuse", order: ["s1", "s2", "s3"], specs: { s1: spec(), s2: spec(), s3: spec() } as Record<string, SlideSpec>, revs: {} as Record<string, number>, pastes: 0, next: 4 };
  const entry = (id: string) => ({ id, rev: `r${s.revs[id] ?? 0}`, layout: "note", title: "", error: null });
  const answer = (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    const id = /slides\/(s\d+)$/.exec(path)?.[1];
    if (path.endsWith("/manifest")) return json({ token: "d", title: "d", slides: s.order.map(entry) });
    if (init?.method === "PATCH") {
      s.specs[id!] = { ...s.specs[id!]!, elements: { s: { ...s.specs[id!]!.elements.s!, props: { title: body[0].value } } } };
      s.revs[id!] = (s.revs[id!] ?? 0) + 1;
      return json({ id, rev: entry(id!).rev, spec: s.specs[id!] });
    }
    if (id) return json({ ...entry(id), spec: s.specs[id] });
    if (path.endsWith("/order")) {
      const rest = s.order.filter((x) => !body.ids.includes(x));
      const at = body.before ? rest.indexOf(body.before) : rest.length;
      s.order = [...rest.slice(0, at), ...body.ids, ...rest.slice(at)];
      return json({ order: s.order });
    }
    s.pastes += 1;
    const ids = (body.slides as SlideSpec[]).map((x) => ((s.specs[`s${s.next}`] = x), `s${s.next++}`));
    const at = s.order.indexOf(body.after) + 1;
    s.order = [...s.order.slice(0, at), ...ids, ...s.order.slice(at)];
    return json({ ids }, 201);
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (s.mode === "away") throw new TypeError("no network");
    if (s.mode === "refuse" && init?.method) return json({ detail: "not in the pack" }, 422);
    const res = answer(String(url), init);
    if (s.mode === "lost" && init?.method) throw new TypeError("the link dropped");
    return res;
  });
  return s;
}

const shelf = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const deck = (s: ReturnType<typeof server>): DeckState => ({
  token: "d", title: "d", manifest: ["s1", "s2", "s3"].map((id) => ({ id, rev: "r0", layout: "note", title: "", error: null })),
  slides: Object.fromEntries(["s1", "s2", "s3"].map((id) => [id, { id, rev: "r0", spec: s.specs[id]!, error: null }])),
  current: "s1", mode: "edit", selectedSlot: null, selection: { ids: [], anchor: null, head: null }, overflow: {}, conflicts: {}, connected: true, notice: null,
});
const ids = (store: Store) => store.get().manifest.map((e) => e.id);
const titleOf = (store: Store, id: string) => store.get().slides[id]?.spec?.elements.s!.props.title;

describe("pages added and moved before the server knows", () => {
  let s: ReturnType<typeof server>;
  let store: Store;
  let box: InstanceType<typeof Outbox>;
  let kept: ReturnType<typeof shelf>;
  const open = () => ((box = new Outbox("k", kept)), (store = new DeckStore(deck(s), box)), pages.followPages(store));
  beforeEach(() => ((s = server()), (kept = shelf()), void open()));
  afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));
  const idle = () => vi.waitFor(() => (void box.flush(), expect(box.get()).toEqual([])));

  it("a page shows at once, then takes the server's name and keeps its own on the screen", async () => {
    pages.addPages(store, [spec()], "s1");
    const temp = store.get().current!;
    expect([sends.isNew(temp), ids(store)]).toEqual([true, ["s1", temp, "s2", "s3"]]);
    expect(store.get().slides[temp]?.spec).toEqual(spec());
    await idle();
    expect([ids(store), store.get().current, store.pages.keyOf("s4")]).toEqual([["s1", "s4", "s2", "s3"], "s4", temp]);
  });

  it("without a link pages, what is typed on them, and moves wait on disk and are sent in order after a restart", async () => {
    s.mode = "away";
    pages.addPages(store, [spec()], "s1");
    const first = store.get().current!;
    await store.commit(first, "title", "typed offline");
    pages.addPages(store, [spec()], first);
    pages.movePages(store, [first], null);
    const second = store.get().current!;
    expect(ids(store)).toEqual(["s1", second, "s2", "s3", first]);
    open();
    expect([ids(store), titleOf(store, first)]).toEqual([["s1", second, "s2", "s3", first], "typed offline"]);
    s.mode = "up";
    await idle();
    expect(s.order).toEqual(["s1", "s5", "s2", "s3", "s4"]);
    expect([ids(store), s.specs.s4!.elements.s!.props.title, titleOf(store, "s4")]).toEqual([s.order, "typed offline", "typed offline"]);
  });

  it("a page whose answer was lost is found, not made again", async () => {
    s.mode = "lost";
    pages.addPages(store, [spec()], "s2");
    await vi.waitFor(() => expect(s.pastes).toBe(1));
    s.mode = "up";
    await store.resync();
    expect(ids(store)).toHaveLength(4);
    await idle();
    expect([s.pastes, ids(store)]).toEqual([1, ["s1", "s2", "s4", "s3"]]);
  });

  it("a page the stream lists at the end before its place is known stays where it was added", async () => {
    pages.addPages(store, [spec()], "s1");
    store.apply({ deck: "d", seq: 1, type: "slide", kind: "event", data: { id: "s4", rev: "r0", baseRev: null, patch: null, removed: false, entry: { id: "s4", rev: "r0", layout: "note", title: "", error: null } } } as never);
    expect(ids(store)).toHaveLength(4);
    await idle();
    expect(ids(store)).toEqual(["s1", "s4", "s2", "s3"]);
  });

  it("news older than the answer takes back neither a new page nor a move", async () => {
    pages.addPages(store, [spec()], "s1");
    pages.movePages(store, ["s2"], null);
    await idle();
    const right = ["s1", "s4", "s3", "s2"];
    store.apply({ deck: "d", seq: 1, type: "order", kind: "event", data: { order: ["s1", "s2", "s3"], title: "d" } } as never);
    expect(ids(store)).toEqual(right);
    store.apply({ deck: "d", seq: 2, type: "slide", kind: "event", data: { id: "s4", rev: "r0", baseRev: null, patch: null, removed: true, entry: null } } as never);
    expect(ids(store)).toEqual(["s1", "s3", "s2"]);
  });

  it("a refused page goes, with what was done to it, and says why", async () => {
    s.mode = "refuse";
    pages.addPages(store, [spec()], "s2");
    const temp = store.get().current!;
    pages.movePages(store, [temp], null);
    await vi.waitFor(() => expect(box.get()).toEqual([]));
    expect([ids(store), store.get().current, store.get().notice?.tone]).toEqual([["s1", "s2", "s3"], "s2", "error"]);
  });

  it("an old list read meanwhile does not undo a move", async () => {
    s.mode = "away";
    pages.movePages(store, ["s1"], null);
    await store.moveTo({ title: "d", slides: deck(s).manifest });
    expect(ids(store)).toEqual(["s2", "s3", "s1"]);
  });
});

describe("the slides a lost answer made", () => {
  const e = (id: string, layout = "note") => ({ id, layout });
  it("are new, side by side after the same slide, with the same layouts", () => {
    const q = { specs: [spec(), spec()], after: "s1", seen: ["s1", "s2"] };
    expect(sends.madeAlready([e("s1"), e("s3"), e("s4"), e("s2")], q)).toEqual(["s3", "s4"]);
    expect(sends.madeAlready([e("s1"), e("s9", "title"), e("s3"), e("s4"), e("s2")], q)).toEqual(["s3", "s4"]);
    expect(sends.madeAlready([e("s1"), e("s3"), e("s2"), e("s4")], q)).toBeNull();
  });
});
