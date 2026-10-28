import { describe, expect, it } from "vitest";
import { recordsDeckWrite } from "../src/server.js";

describe("recordsDeckWrite", () => {
  const deck = "/abcdefgh";

  it("records a real user write to a slide and a reorder", () => {
    expect(recordsDeckWrite("PATCH", "user", `${deck}/slides/s001`)).toBe(true);
    expect(recordsDeckWrite("POST", "user", `${deck}/order`)).toBe(true);
  });

  it("never records GET or HEAD", () => {
    expect(recordsDeckWrite("GET", "user", `${deck}/slides/s001`)).toBe(false);
    expect(recordsDeckWrite("HEAD", "user", `${deck}/slides/s001`)).toBe(false);
  });

  it("never records an agent or CLI write as a user write", () => {
    expect(recordsDeckWrite("POST", "cli", `${deck}/slides/s001`)).toBe(false);
    expect(recordsDeckWrite("POST", "agent", `${deck}/slides/s001`)).toBe(false);
  });

  it("never records undo or redo steps", () => {
    expect(recordsDeckWrite("POST", "user", `${deck}/undo`)).toBe(false);
    expect(recordsDeckWrite("POST", "user", `${deck}/redo`)).toBe(false);
  });

  it("never records the streamed export routes", () => {
    expect(recordsDeckWrite("POST", "user", `${deck}/export-pdf`)).toBe(false);
    expect(recordsDeckWrite("POST", "user", `${deck}/export-pdf-notes`)).toBe(false);
    expect(recordsDeckWrite("POST", "user", `${deck}/export-pptx`)).toBe(false);
    expect(recordsDeckWrite("POST", "user", `${deck}/export-folio`)).toBe(false);
  });
});
