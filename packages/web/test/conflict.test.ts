import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SlideSpec } from "@folio/core";
import type { SlideRecord } from "../src/boot";

const h = vi.hoisted(() => {
  class ApiError extends Error {
    constructor(readonly status: number, readonly problem: Record<string, unknown>) {
      super(String(problem.detail ?? problem.title ?? status));
    }
  }
  const apiSlide = vi.fn();
  const apiPatch = vi.fn();
  const apiHistory = vi.fn();
  return { ApiError, apiSlide, apiPatch, apiHistory };
});

vi.mock("../src/api", () => ({
  ApiError: h.ApiError,
  api: {
    patch: (...args: unknown[]) => h.apiPatch(...args),
    slide: (...args: unknown[]) => h.apiSlide(...args),
    manifest: vi.fn(),
    deckPack: vi.fn(),
    history: (...args: unknown[]) => h.apiHistory(...args),
  },
}));

import { DeckStore } from "../src/editor/deckState";

const spec = (props: Record<string, unknown>): SlideSpec => ({ root: "s", elements: { s: { type: "note-figure", props, children: [] } } });
const record = (rev: string, props: Record<string, unknown>) => ({ id: "s001", rev, spec: spec(props), error: null });

function store(rev: string, props: Record<string, unknown>): DeckStore {
  return new DeckStore({
    token: "t", title: "d", manifest: [{ id: "s001", rev, layout: "note-figure", title: "", error: null }],
    slides: { s001: record(rev, props) }, current: "s001", mode: "edit", selectedSlot: null,
    selection: { current: "s001", anchor: "s001", ids: ["s001"] }, overflow: {}, conflicts: {}, connected: true, notice: null,
  });
}

beforeEach(() => { h.apiSlide.mockReset(); h.apiPatch.mockReset(); h.apiHistory.mockReset(); });

describe("deck store commit conflict", () => {
  it("re-applies (no conflict) when a worker changed a different slot", async () => {
    const s = store("r3", { title: "SECOND DECK", caption: "Uptake of **CO_{2}** is shown by the user" });
    h.apiSlide.mockResolvedValueOnce(record("r3", { title: "SECOND DECK", caption: "Uptake of **CO_{2}** is shown by the user" }));
    await s.beginEdit("s001", "caption");
    // The worker changed title; the server is now at r4 with the caption unchanged.
    h.apiPatch.mockRejectedValueOnce(new h.ApiError(409, {
      detail: "slide s001 is at r4, not r3",
      current: record("r4", { title: "TITLE BY WORKER", caption: "Uptake of **CO_{2}** is shown by the user" }),
    }));
    // The re-apply (second call) succeeds.
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r5", spec: spec({ title: "TITLE BY WORKER", caption: "Uptake of **CO_{2}** is shown by the user again" }) });
    await s.commit("s001", "caption", "Uptake of **CO_{2}** is shown by the user again");
    expect(s.get().conflicts["s001"]).toBeUndefined();
    expect(h.apiPatch).toHaveBeenCalledTimes(2);
  });

  it("keeps a conflict when a worker changed the same slot", async () => {
    const s = store("r1", { title: "SECOND DECK", caption: "Uptake of **CO_{2}** is shown" });
    h.apiSlide.mockResolvedValueOnce(record("r1", { title: "SECOND DECK", caption: "Uptake of **CO_{2}** is shown" }));
    await s.beginEdit("s001", "caption");
    h.apiPatch.mockRejectedValueOnce(new h.ApiError(409, {
      detail: "slide s001 is at r2, not r1",
      current: record("r2", { title: "SECOND DECK", caption: "Changed by worker w9" }),
    }));
    await s.commit("s001", "caption", "Uptake of **CO_{2}** is shown by the user");
    expect(s.get().conflicts["s001"]).toBeDefined();
    expect(h.apiPatch).toHaveBeenCalledTimes(1);
  });

  it("re-applies (no conflict) even when the local slide is stale behind our own resolution", async () => {
    // The local slide still shows the pre-Keep-mine caption; the server is ahead.
    const s = store("r2", { title: "SECOND DECK", caption: "Changed by worker w9" });
    // beginEdit reads the server's latest: the Keep-mine result.
    h.apiSlide.mockResolvedValueOnce(record("r3", { title: "SECOND DECK", caption: "Uptake of **CO_{2}** is shown by the user" }));
    await s.beginEdit("s001", "caption");
    // A worker then changed the title only.
    h.apiPatch.mockRejectedValueOnce(new h.ApiError(409, {
      detail: "slide s001 is at r4, not r3",
      current: record("r4", { title: "TITLE BY WORKER", caption: "Uptake of **CO_{2}** is shown by the user" }),
    }));
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r5", spec: spec({ title: "TITLE BY WORKER", caption: "Uptake of **CO_{2}** is shown by the user again" }) });
    await s.commit("s001", "caption", "Uptake of **CO_{2}** is shown by the user again");
    expect(s.get().conflicts["s001"]).toBeUndefined();
    expect(h.apiPatch).toHaveBeenCalledTimes(2);
  });

  it("surfaces a refused undo as a one-line status", async () => {
    const s = store("r1", { title: "x" });
    h.apiHistory.mockRejectedValueOnce(new h.ApiError(409, { title: "History refused", detail: "slides/s001.json changed since this operation" }));
    await s.historyStep("undo");
    expect(s.get().notice?.text).toBe("undo refused: the slide changed while you worked.");
    expect(s.get().notice?.tone).toBe("error");
  });

  it("leaves a nothing-to-undo reply silent", async () => {
    const s = store("r1", { title: "x" });
    h.apiHistory.mockRejectedValueOnce(new h.ApiError(409, { title: "History refused", detail: "nothing to undo by user" }));
    await s.historyStep("undo");
    expect(s.get().notice).toBeNull();
  });
});

describe("deck store beginEdit race", () => {
  it("discards a stale beginEdit that lands after a commit, so the next commit uses the newest rev", async () => {
    const s = store("r0", { caption: "hello" });
    let resolveSlide!: (r: SlideRecord) => void;
    const pending = new Promise<SlideRecord>((resolve) => { resolveSlide = resolve; });
    h.apiSlide.mockReturnValueOnce(pending);
    const begin = s.beginEdit("s001", "caption");
    // The size commit starts and succeeds while the beginEdit GET is in flight.
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r1", spec: spec({ caption: "hello again" }) });
    await s.commit("s001", "caption", "hello again");
    // The late GET carries the pre-commit rev r0, so it must be discarded.
    resolveSlide(record("r0", { caption: "hello" }));
    await begin;
    // The colour commit must patch against r1 (the newest rev), not r0.
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r2", spec: spec({ caption: "hello again coloured" }) });
    await s.commit("s001", "caption", "hello again coloured");
    expect(s.get().conflicts["s001"]).toBeUndefined();
    expect(h.apiPatch).toHaveBeenCalledTimes(2);
    expect(h.apiPatch).toHaveBeenNthCalledWith(1, "t", "s001", expect.anything(), "r0");
    expect(h.apiPatch).toHaveBeenNthCalledWith(2, "t", "s001", expect.anything(), "r1");
  });

  it("discards a beginEdit when the record's rev moved while the fetch was in flight", async () => {
    const s = store("r0", { caption: "hello" });
    let resolveSlide!: (r: SlideRecord) => void;
    const pending = new Promise<SlideRecord>((resolve) => { resolveSlide = resolve; });
    h.apiSlide.mockReturnValueOnce(pending);
    const begin = s.beginEdit("s001", "caption");
    // A live event moves the slide while the GET is in flight.
    s.set((state) => ({ ...state, slides: { ...state.slides, s001: record("r1", { caption: "hello" }) } }));
    resolveSlide(record("r0", { caption: "hello" }));
    await begin;
    // No editStart was recorded, so the commit patches against the current rev r1.
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r2", spec: spec({ caption: "hello coloured" }) });
    await s.commit("s001", "caption", "hello coloured");
    expect(s.get().conflicts["s001"]).toBeUndefined();
    expect(h.apiPatch).toHaveBeenCalledTimes(1);
    expect(h.apiPatch).toHaveBeenCalledWith("t", "s001", expect.anything(), "r1");
  });
});

describe("deck store table cell commit", () => {
  const table = (cell: string, other = "b") => ({ columns: ["A", "B"], rows: [[cell, other]] });
  it("saves one replace op of the cell against the revision typing began on", async () => {
    const s = store("r1", { "table:a": table("a") });
    h.apiSlide.mockResolvedValueOnce(record("r1", { "table:a": table("a") }));
    await s.beginEdit("s001", "table:a");
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r2", spec: spec({ "table:a": table("typed") }) });
    await s.commit("s001", "table:a", "typed", "/rows/0/0");
    expect(h.apiPatch).toHaveBeenCalledWith("t", "s001", [{ op: "replace", path: "/elements/s/props/table:a/rows/0/0", value: "typed" }], "r1");
  });
  it("re-applies the cell when a worker changed another cell of the same table", async () => {
    const s = store("r1", { "table:a": table("a") });
    h.apiSlide.mockResolvedValueOnce(record("r1", { "table:a": table("a") }));
    await s.beginEdit("s001", "table:a");
    h.apiPatch.mockRejectedValueOnce(new h.ApiError(409, { detail: "moved", current: record("r2", { "table:a": table("a", "worker") }) }));
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r3", spec: spec({ "table:a": table("typed", "worker") }) });
    await s.commit("s001", "table:a", "typed", "/rows/0/0");
    expect(s.get().conflicts["s001"]).toBeUndefined();
    expect(h.apiPatch).toHaveBeenLastCalledWith("t", "s001", [{ op: "replace", path: "/elements/s/props/table:a/rows/0/0", value: "typed" }], "r2");
  });
  it("keeps a conflict on the cell when a worker changed that cell, and Keep mine replaces only it", async () => {
    const s = store("r1", { "table:a": table("a") });
    h.apiSlide.mockResolvedValueOnce(record("r1", { "table:a": table("a") }));
    await s.beginEdit("s001", "table:a");
    h.apiPatch.mockRejectedValueOnce(new h.ApiError(409, { detail: "moved", current: record("r2", { "table:a": table("worker", "worker") }) }));
    await s.commit("s001", "table:a", "typed", "/rows/0/0");
    expect(s.get().conflicts["s001"]).toMatchObject({ slot: "table:a", path: "/rows/0/0", mine: "typed" });
    h.apiPatch.mockResolvedValueOnce({ id: "s001", rev: "r3", spec: spec({ "table:a": table("typed", "worker") }) });
    await s.resolveConflict("s001", "mine");
    expect(h.apiPatch).toHaveBeenLastCalledWith("t", "s001", [{ op: "replace", path: "/elements/s/props/table:a/rows/0/0", value: "typed" }], "r2");
  });
});
