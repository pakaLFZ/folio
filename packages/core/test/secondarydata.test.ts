import { describe, expect, it } from "vitest";
import { exportReadme, formatBytes, isHiddenPath, isRawDataFile, isRenderedImage, rawDataFiles, rawDataWarnings, RAW_DATA_LIMIT_BYTES, WARNING_CODES } from "../src/index.js";

const LIMIT = RAW_DATA_LIMIT_BYTES;

describe("the raw-data rule", () => {
  it("is 5 MB on the 1024 base, and only a file larger than it is raw", () => {
    expect(LIMIT).toBe(5_242_880);
    expect(isRawDataFile("fig/a/plot.json", LIMIT)).toBe(false);
    expect(isRawDataFile("fig/a/plot.json", LIMIT + 1)).toBe(true);
    expect(isRawDataFile("data/run.npz", LIMIT - 1)).toBe(false);
  });

  it("never counts rendered images, whatever their case or size", () => {
    for (const path of ["fig/a.png", "fig/a.JPG", "fig/a.jpeg", "fig/a.svg", "fig/a.pdf", "fig/a.tiff", "fig/a.tif", "fig/a.webp", "fig/a.gif", "fig/a.eps"]) {
      expect(isRenderedImage(path)).toBe(true);
      expect(isRawDataFile(path, LIMIT * 100)).toBe(false);
    }
    for (const path of ["fig/a.csv", "fig/a.json", "fig/a.npz", "fig/a.h5", "fig/png.txt"]) expect(isRawDataFile(path, LIMIT * 2)).toBe(true);
  });

  it("never counts a file in a hidden folder, a hidden file or an earlier export", () => {
    for (const path of [".folio/hooks/abc.out.json", ".shots/s001.json", "slides/.archive/s002.json", ".big.csv"]) {
      expect(isHiddenPath(path)).toBe(true);
      expect(isRawDataFile(path, LIMIT * 2)).toBe(false);
    }
    expect(isRawDataFile("talk.folio.zip", LIMIT * 2)).toBe(false);
  });
});

describe("FOLIO-DAT-001", () => {
  const files = [
    { path: "fig/z/plot.json", bytes: 3 * 1024 ** 3 },
    { path: "fig/a/plot.csv", bytes: 1200 },
    { path: "comments/c1/data.csv", bytes: LIMIT + 1 },
    { path: "fig/a/plot.png", bytes: LIMIT * 4 },
  ];

  it("is in the code catalog as a data warning", () => {
    expect(WARNING_CODES["FOLIO-DAT-001"]).toMatchObject({ severity: "warning", kind: "fail", source: "data" });
  });

  it("names each raw file with its size and the fix, on the deck rather than a slide, sorted by path", () => {
    expect(rawDataFiles(files).map((f) => f.path)).toEqual(["comments/c1/data.csv", "fig/z/plot.json"]);
    const warnings = rawDataWarnings("d1b2c3d4", files, "2026-12-21T00:00:00.000Z");
    expect(warnings.map((w) => w.args.path)).toEqual(["comments/c1/data.csv", "fig/z/plot.json"]);
    const big = warnings[1]!;
    expect(big.location).toEqual({ deck: "d1b2c3d4", slide: "" });
    expect(big.message).toContain("Deck file fig/z/plot.json is 3.0 GB, over the 5.0 MB limit");
    expect(big.message).toContain("folio_hook.write_source");
    expect(big.message).toContain("folio deck export leaves it out");
  });

  it("keeps its fingerprint when the file grows, so the baseline says updated", () => {
    const [a] = rawDataWarnings("d", [{ path: "x.csv", bytes: LIMIT + 1 }], "t");
    const [b] = rawDataWarnings("d", [{ path: "x.csv", bytes: LIMIT * 3 }], "t");
    expect(a!.id).toBe(b!.id);
    expect(a!.args.size).not.toBe(b!.args.size);
  });

  it("formats sizes on the 1024 base", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(LIMIT)).toBe("5.0 MB");
    expect(formatBytes(2.9 * 1024 ** 3)).toBe("2.9 GB");
  });
});

describe("the export README", () => {
  const head = {
    format: 1, folio: "0.1.0", exportedAt: "2026-12-21T00:00:00.000Z",
    deck: { id: "c0ffee00c0ffee00", title: "Talk", folder: "talk", template: "plain@1" },
    pack: { name: "plain", version: 1, folder: "templates/plain" },
    options: { comments: false, cache: true, raw: false, pdf: null }, slides: [], warnings: [], notes: [],
  };

  it("lists the raw files left out, and says nothing of them when none were", () => {
    const text = exportReadme({ ...head, skippedRaw: [{ path: "fig/z/plot.json", bytes: 3 * 1024 ** 3 }] });
    expect(text).toContain("## Raw data left out");
    expect(text).toContain("- `fig/z/plot.json` (3.0 GB)");
    expect(text).toContain("--include-raw");
    expect(exportReadme({ ...head, skippedRaw: [] })).not.toContain("Raw data left out");
  });
});
