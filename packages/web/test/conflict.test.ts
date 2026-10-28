import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SlideSpec } from "@folio/core";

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
