import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { QueuedReply, Shelf } from "../src/comments/outbox";

let Outbox: typeof import("../src/comments/outbox").Outbox;
let unheld: typeof import("../src/comments/outbox").unheld;
beforeAll(async () => {
  vi.resetModules();
  vi.doUnmock("../src/api");
  ({ Outbox, unheld } = await import("../src/comments/outbox"));
});
afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()));
// The real api modules read here must not stand in another file's way.
afterAll(() => void vi.resetModules());

const disk = (): Shelf & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) };
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const comment = { kind: "create", deck: "d", slide: "s1", region: null, marks: [], text: "hello", uploads: [], known: [] } as const;
const say = (text: string) => ({ ...comment, marks: [], uploads: [], known: [], text });

/** A server that can be away, refuse, or take a comment and lose the answer. */
function server() {
  const state = { mode: "up" as "up" | "away" | "lost" | "refuse", comments: [] as { id: string; slide: string; thread: { author: string; text: string }[] }[], posts: 0 };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (state.mode === "away") throw new TypeError("no network");
    if (init?.method !== "POST") return json({ comments: state.comments });
    state.posts += 1;
    if (state.mode === "refuse") return json({ detail: "no such slide" }, 422);
    const body = JSON.parse(String(init.body)) as { slide: string; text: string };
    state.comments.push({ id: `c${state.comments.length}`, slide: body.slide, thread: [{ author: "user", text: body.text }] });
    if (state.mode === "lost") throw new TypeError("the link dropped");
    return json({ id: "c" }, 201);
  });
  return state;
}

describe("the outbox", () => {
  it("keeps what cannot be sent on disk, over a restart, and sends it in order", async () => {
    const s = server();
    const shelf = disk();
    s.mode = "away";
    const before = new Outbox("k", shelf);
    before.add(say("one"));
    before.add(say("two"));
    await before.flush();
    expect(JSON.parse(shelf.kept.get("k")!)).toHaveLength(2);
    s.mode = "up";
    const after = new Outbox("k", shelf);
    await after.flush();
    expect(s.comments.map((c) => c.thread[0]!.text)).toEqual(["one", "two"]);
    expect([after.get(), shelf.kept.size]).toEqual([[], 0]);
  });

  it("tells what the server answered before the item goes, also when only a later look finds it there", async () => {
    const s = server();
    const box = new Outbox("k", disk());
    const heard: [string, number][] = [];
    box.onAnswer((c) => heard.push([c.id, box.get().length]));
    s.mode = "lost";
    box.add(say("found later"));
    await vi.waitFor(() => expect(s.comments).toHaveLength(1));
    s.mode = "up";
    await vi.waitFor(() => (void box.flush(), expect(box.get()).toEqual([])));
    expect(heard).toEqual([["c0", 1]]);
    expect(s.posts).toBe(1);
  });

  it("does not say twice what arrived though its answer was lost", async () => {
    const s = server();
    const box = new Outbox("k", disk());
    s.mode = "lost";
    box.add(say("once"));
    await vi.waitFor(() => expect(s.posts).toBe(1));
    s.mode = "up";
    await vi.waitFor(async () => (await box.flush(), expect(box.get()).toEqual([])));
    expect([s.posts, s.comments.length]).toEqual([1, 1]);
  });

  it("holds a refused item for the user and lets the rest go on", async () => {
    const s = server();
    const box = new Outbox("k", disk());
    s.mode = "refuse";
    box.add(say("bad"));
    await vi.waitFor(() => expect(box.get()[0]!.refused).toBe("no such slide"));
    s.mode = "up";
    box.add(say("good"));
    await vi.waitFor(() => expect(box.get().map((q) => q.refused)).toEqual(["no such slide"]));
    expect(s.comments.map((c) => c.thread[0]!.text)).toEqual(["good"]);
    box.drop(box.get()[0]!.key);
    expect(box.get()).toEqual([]);
  });

  it("sends nothing while a saved copy is shown", async () => {
    const s = server();
    const box = new Outbox("k", disk(), false);
    box.add(say("later"));
    await box.flush();
    expect([s.posts, box.get().length]).toEqual([0, 1]);
  });
});

describe("unheld", () => {
  const reply = (text: string) => ({ kind: "reply", key: text, deck: "d", at: "", cid: "c", text, uploads: [], from: 1 }) as QueuedReply;
  const said = (author: string, text: string) => ({ author, text });
  it("holds a reply until the thread has the user's own later message with its text, two alike counted as two", () => {
    expect(unheld([reply("ok")], [said("user", "ok"), said("agent", "ok")])).toHaveLength(1);
    expect(unheld([reply("ok"), reply("ok")], [said("user", "ok"), said("user", "ok")])).toHaveLength(1);
  });
});
