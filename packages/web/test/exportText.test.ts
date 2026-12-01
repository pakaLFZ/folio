import { describe, expect, it } from "vitest";
import { fileSize, savedText } from "../src/editor/exportText";

describe("savedText", () => {
  it("names the file being downloaded", () => {
    expect(savedText({ file: "example-1.pdf", warnings: 0, stale: [] })).toBe("Downloading example-1.pdf");
  });
  it("adds the size and the counts", () => {
    expect(savedText({ file: "talk.pdf", bytes: 52_450_000, warnings: 1, stale: ["s001/a", "s002/b"] })).toBe("Downloading talk.pdf (52.5 MB), 1 warning, 2 figures still drawing");
    expect(savedText({ file: "talk.pptx", bytes: 2048, warnings: 0, stale: [], approximations: 2 })).toBe("Downloading talk.pptx (2 kB), 2 objects drawn as pictures");
  });
});

describe("fileSize", () => {
  it("reads in decimal units", () => {
    expect(fileSize(999)).toBe("999 B");
    expect(fileSize(12_345)).toBe("12 kB");
    expect(fileSize(110_180_000)).toBe("110.2 MB");
  });
});
