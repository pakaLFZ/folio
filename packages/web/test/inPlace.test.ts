import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { CommentView } from "../src/comments/useComments";

let pageOf: typeof import("../src/nav").pageOf;
let setBoot: typeof import("../src/boot").setBoot;
let boot: typeof import("../src/boot").boot;
let withComment: typeof import("../src/comments/useComments").withComment;
let distanceTo: typeof import("../src/comments/cursorBar").distanceTo;
beforeAll(async () => {
  vi.resetModules();
  vi.stubGlobal("location", new URL("http://127.0.0.1:4319/"));
  ({ pageOf } = await import("../src/nav"));
  ({ setBoot, boot } = await import("../src/boot"));
  ({ withComment } = await import("../src/comments/useComments"));
  ({ distanceTo } = await import("../src/comments/cursorBar"));
});
afterAll(() => (vi.unstubAllGlobals(), void vi.resetModules()));

describe("pages opened in place", () => {
  const page = (path: string) => pageOf(new URL(path, "http://127.0.0.1:4319"));

  it("are the deck list with or without a folder, the board and a deck", () => {
    expect([page("/"), page("/?folder=alf"), page("/inbox"), page("/6e6478e6/?slide=s001")]).toEqual(["landing", "landing", "inbox", "deck:6e6478e6"]);
  });

  it("are not the settings, the presenter view, a printed page or another site", () => {
    expect([page("/settings"), page("/6e6478e6/present"), page("/6e6478e6/?print=1"), pageOf(new URL("http://elsewhere.test/"))]).toEqual([null, null, null, null]);
  });

  it("keep the device and the board's deck list choice on a page that names neither", () => {
    setBoot({ view: "inbox", root: "/", editor: { showDeckList: true } });
    setBoot({ view: "landing", root: "/" });
    expect([boot.view, boot.editor]).toEqual(["landing", { showDeckList: true }]);
  });
});

describe("a comment put into the list", () => {
  const c = (id: string, updatedAt: string, words: number) => ({ id, updatedAt, thread: Array.from({ length: words }, () => ({ text: "x" })) }) as unknown as CommentView;

  it("is added when new, takes its earlier state's place, and gives way to a later one", () => {
    const list = [c("a", "2026-12-24T01", 1)];
    expect(withComment(list, c("b", "2026-12-24T02", 1)).map((x) => x.id)).toEqual(["a", "b"]);
    expect(withComment(list, c("a", "2026-12-24T02", 2))[0]!.thread).toHaveLength(2);
    expect(withComment(list, c("a", "2026-12-23T09", 5))[0]!.thread).toHaveLength(1);
  });
});

describe("the page nearest the pointer", () => {
  it("is 0 away inside a page and as far as its nearest edge outside", () => {
    const r = { left: 10, top: 10, right: 110, bottom: 60 };
    expect([distanceTo(r, 50, 30), distanceTo(r, 0, 30), distanceTo(r, 113, 64)]).toEqual([0, 10, 5]);
  });
});
