import { describe, expect, it, vi } from "vitest";
import type { SlideSpec } from "@folio/core";

vi.mock("../src/api", () => ({
  ApiError: class ApiError extends Error {},
  api: { patch: vi.fn(), slide: vi.fn(), manifest: vi.fn(), deckPack: vi.fn(), history: vi.fn() },
}));

import { DeckStore } from "../src/editor/deckState";

const spec = (): SlideSpec => ({ root: "s", elements: { s: { type: "note-figure", props: {}, children: [] } } });
const entry = (id: string) => ({ id, rev: "r1", layout: "note-figure", title: "", error: null });
const record = (id: string) => ({ id, rev: "r1", spec: spec(), error: null });
const conflict = (id: string) => ({ slot: "caption", mine: "mine", theirs: record(id) });
const removed = (id: string) => ({
  deck: "d",
  seq: 1,
  type: "slide",
  kind: "event" as const,
  data: { id, rev: "r1", baseRev: null, patch: null, removed: true, entry: null },
});

function store(current = "s2"): DeckStore {
  const ids = ["s1", "s2", "s3"];
  return new DeckStore({
    token: "t", title: "d",
    manifest: ids.map(entry),
    slides: Object.fromEntries(ids.map((id) => [id, record(id)])),
    current, mode: "edit", selectedSlot: "caption",
    selection: { ids: ["s1", "s2"], anchor: "s1", head: "s2" },
    overflow: {},
    conflicts: Object.fromEntries(ids.map((id) => [id, conflict(id)])),
    renderErrors: Object.fromEntries(ids.map((id) => [id, { rev: "r1", message: "boom" }])),
    connected: true, notice: null,
  });
}

describe("deck store slide removal", () => {
  it("drops a non-current slide's spec, conflict and render error, leaving selection alone", () => {
    const s = store();
    s.apply(removed("s3"));
    const state = s.get();
    expect(state.manifest.map((e) => e.id)).toEqual(["s1", "s2"]);
    expect(Object.keys(state.slides)).toEqual(["s1", "s2"]);
    expect(Object.keys(state.conflicts)).toEqual(["s1", "s2"]);
    expect(Object.keys(state.renderErrors ?? {})).toEqual(["s1", "s2"]);
    expect(state.current).toBe("s2");
    expect(state.selectedSlot).toBe("caption");
    expect(state.selection).toEqual({ ids: ["s1", "s2"], anchor: "s1", head: "s2" });
  });

  it("moves current to the nearest remaining slide and clears the slot and selection when the current slide is removed", () => {
    const s = store("s2");
    s.apply(removed("s2"));
    const state = s.get();
    expect(state.manifest.map((e) => e.id)).toEqual(["s1", "s3"]);
    expect(state.current).toBe("s3");
    expect(Object.keys(state.slides)).toEqual(["s1", "s3"]);
    expect(Object.keys(state.conflicts)).toEqual(["s1", "s3"]);
    expect(Object.keys(state.renderErrors ?? {})).toEqual(["s1", "s3"]);
    expect(state.selectedSlot).toBeNull();
    expect(state.selection).toEqual({ ids: ["s1"], anchor: "s1", head: null });
  });

  it("resets the anchor when the removed slide was the anchor", () => {
    const s = store("s2");
    s.apply(removed("s1"));
    const state = s.get();
    expect(state.current).toBe("s2");
    expect(state.selectedSlot).toBe("caption");
    expect(state.selection).toEqual({ ids: ["s2"], anchor: null, head: "s2" });
  });

  it("clears current and the selection when the last slide is removed", () => {
    const s = new DeckStore({
      token: "t", title: "d",
      manifest: [entry("s1")],
      slides: { s1: record("s1") },
      current: "s1", mode: "edit", selectedSlot: "caption",
      selection: { ids: ["s1"], anchor: "s1", head: "s1" },
      overflow: {},
      conflicts: { s1: conflict("s1") },
      renderErrors: { s1: { rev: "r1", message: "boom" } },
      connected: true, notice: null,
    });
    s.apply(removed("s1"));
    const state = s.get();
    expect(state.manifest).toEqual([]);
    expect(state.current).toBeNull();
    expect(Object.keys(state.slides)).toEqual([]);
    expect(Object.keys(state.conflicts)).toEqual([]);
    expect(state.renderErrors).toEqual({});
    expect(state.selectedSlot).toBeNull();
    expect(state.selection).toEqual({ ids: [], anchor: null, head: null });
  });
});
