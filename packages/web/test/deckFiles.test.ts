import { describe, expect, it, vi } from "vitest";
import type { StreamMessage } from "@folio/core";

// The store's `api` is only exercised by slide/pack/order paths; `applyFile`
// never calls it. Mock it so importing the store does not load `boot.ts`
// (which reads `window.__FOLIO__`, absent under the node test runner).
vi.mock("../src/api", () => ({
  ApiError: class ApiError extends Error {},
  api: { patch: vi.fn(), slide: vi.fn(), manifest: vi.fn(), deckPack: vi.fn(), history: vi.fn() },
}));

import { DeckStore } from "../src/editor/deckState";

const file = (path: string, v: string | null): StreamMessage =>
  ({ deck: "t", seq: 1, type: "file", kind: "event", data: { path, v } });

function store(): DeckStore {
  return new DeckStore({
    token: "t", title: "d", manifest: [], slides: {}, current: null, mode: "edit", selectedSlot: null,
    selection: { ids: [], anchor: null, head: null }, overflow: {}, conflicts: {}, connected: true, notice: null,
  });
}

describe("deck store file versioning", () => {
  it("versions a comment screenshot like any other deck file", () => {
    const s = store();
    s.apply(file("comments/cm1/shot-slide.png", "abc"));
    expect(s.get().files?.["comments/cm1/shot-slide.png"]).toBe("abc");
  });

  it("versions a comment record JSON too", () => {
    const s = store();
    s.apply(file("comments/cm1.json", "v1"));
    expect(s.get().files?.["comments/cm1.json"]).toBe("v1");
  });

  it("versions a non-comment deck file", () => {
    const s = store();
    s.apply(file("figures/a.png", "abc"));
    expect(s.get().files?.["figures/a.png"]).toBe("abc");
  });

  it("marks a gone file with a version no cached copy has", () => {
    const s = store();
    s.apply(file("figures/a.png", null));
    expect(s.get().files?.["figures/a.png"]).toMatch(/^gone-/);
  });

  it("does not rewrite the map when the version is unchanged", () => {
    const s = store();
    s.apply(file("comments/cm1/shot-slide.png", "abc"));
    const files = s.get().files;
    s.apply(file("comments/cm1/shot-slide.png", "abc"));
    expect(s.get().files).toBe(files);
  });
});
